import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:plango_mobile/core/database/planner_database.dart';
import 'package:plango_mobile/core/models/planner_models.dart';
import 'package:plango_mobile/core/network/api_error.dart';
import 'package:plango_mobile/core/sync/sync_models.dart';
import 'package:plango_mobile/core/sync/workspace_api.dart';

enum SyncStatus {
  /// 아직 한 번도 맞추지 않았다.
  idle,
  syncing,
  synced,

  /// 연결이 없다. 연결되면 알아서 다시 보낸다.
  offline,

  /// 서버에 문제가 있다. 간격을 늘려 가며 다시 시도한다.
  serverError,

  /// 다시 로그인해야 보낼 수 있다. 변경은 기기에 그대로 남아 있다.
  authExpired,
}

/// Outbox 의 변경을 순서대로 보내고, 서버에서 바뀐 내용을 받아 로컬 DB 에 반영한다.
///
/// 받기 전에 먼저 보낸다. 그래야 내 변경이 어느 버전에서 시작했는지 잃지 않아 충돌을 알아낼 수 있다.
class SyncService extends ChangeNotifier {
  SyncService({
    required this._database,
    required this._api,
    required this.onChanged,
  });

  static const Duration _debounce = Duration(milliseconds: 600);
  static const Duration _firstRetry = Duration(seconds: 5);
  static const Duration _maxRetry = Duration(minutes: 5);

  final PlannerDatabase _database;
  final WorkspaceApi _api;

  /// 로컬 DB 의 내용이 바뀌면 부른다. 화면의 상태를 다시 읽는 데 쓴다.
  final Future<void> Function() onChanged;

  SyncStatus _status = SyncStatus.idle;
  List<OutboxEntry> _entries = const [];
  Timer? _timer;
  Future<void>? _running;
  bool _shouldRepeat = false;
  int _failures = 0;
  bool _isDisposed = false;

  SyncStatus get status => _status;

  /// 아직 서버가 확인하지 않은 변경. 먼저 만든 것부터.
  List<OutboxEntry> get entries => _entries;

  /// 서버로 보내기를 기다리는 변경의 수.
  int get pendingCount =>
      _entries.where((entry) => entry.status == OutboxStatus.pending).length;

  /// 사용자가 골라야 하는 변경.
  List<OutboxEntry> get problems =>
      _entries.where((entry) => entry.status != OutboxStatus.pending).toList();

  bool get hasUnsentChanges => _entries.isNotEmpty;

  /// 바꾼 내용이 생겼을 때 부른다. 연달아 바꾸면 마지막 것부터 잠시 기다렸다 보낸다.
  Future<void> notifyLocalChange() async {
    await _refreshEntries();
    _schedule(_debounce);
  }

  /// 지금 바로 맞춘다. 이미 맞추는 중이면 끝난 뒤 한 번 더 한다.
  Future<void> sync() {
    _timer?.cancel();
    if (_running case final running?) {
      _shouldRepeat = true;
      return running;
    }
    return _running = _runUntilSettled().whenComplete(() => _running = null);
  }

  Future<void> _runUntilSettled() async {
    do {
      _shouldRepeat = false;
      await _run();
    } while (_shouldRepeat && !_isDisposed);
  }

  Future<void> _run() async {
    _setStatus(SyncStatus.syncing);
    try {
      await _push();
      await _pull();
      _failures = 0;
      _setStatus(SyncStatus.synced);
    } on NetworkException {
      _setStatus(SyncStatus.offline);
      _scheduleRetry();
    } on AuthExpiredException {
      _setStatus(SyncStatus.authExpired);
    } on ApiException {
      _setStatus(SyncStatus.serverError);
      _scheduleRetry();
    }
    await _refreshEntries();
  }

  /// 만든 순서대로 보낸다. 막힌 변경이 있으면 그 항목과 이어진 것만 남기고 나머지는 계속 보낸다.
  Future<void> _push() async {
    while (true) {
      final entry = _findSendable(await _database.readOutbox());
      if (entry == null) {
        return;
      }
      final body = await _database.beginSend(entry.sequence);
      try {
        await _database.completeSend(entry, await _api.save(body));
      } on ApiException catch (error) {
        if (error.isTemporary) {
          rethrow;
        }
        await _database.markProblem(
          entry.sequence,
          status: error.code == 'VERSION_CONFLICT'
              ? OutboxStatus.conflict
              : OutboxStatus.rejected,
          code: error.code,
          message: error.message,
          conflicts: [
            for (final conflict in error.details['conflicts'] as List? ?? [])
              VersionConflict.fromJson(conflict as Map<String, dynamic>),
          ],
        );
      }
      await _refreshEntries();
    }
  }

  static OutboxEntry? _findSendable(List<OutboxEntry> entries) {
    final blockedRefs = <String>{};
    for (final entry in entries) {
      final refs = entry.changes.touchedRefs;
      final isBlocked =
          entry.status != OutboxStatus.pending ||
          refs.any(blockedRefs.contains) ||
          entry.changes.linkedRefs.any(blockedRefs.contains);
      if (!isBlocked) {
        return entry;
      }
      blockedRefs.addAll(refs);
    }
    return null;
  }

  Future<void> _pull() async {
    final revision = await _database.readRevision();
    var changes = revision == null
        ? await _api.fetchSnapshot()
        : await _api.fetchChanges(revision);
    if (changes.isReset) {
      changes = await _api.fetchSnapshot();
    }
    await _database.applyRemote(changes);
    await onChanged();
  }

  /// 충돌이면 내 내용을 서버의 지금 버전 위에 덮어쓰고, 거절된 변경이면 그대로 다시 보낸다.
  Future<void> retry(OutboxEntry entry) async {
    await _database.retry(entry);
    await _refreshEntries();
    await sync();
  }

  /// 내 변경을 버리고 서버에서 받은 내용으로 되돌린다.
  Future<void> discard(OutboxEntry entry) async {
    await _database.discard(entry);
    await _refreshEntries();
    await onChanged();
  }

  /// 충돌한 항목의 서버 내용. 다른 기기에서 지웠으면 null.
  Future<Json?> readRemote(VersionConflict conflict) =>
      _database.readRemote(conflict.entity, conflict.id);

  Future<void> refreshEntries() => _refreshEntries();

  Future<void> _refreshEntries() async {
    if (_isDisposed) {
      return;
    }
    _entries = await _database.readOutbox();
    _notify();
  }

  void _setStatus(SyncStatus status) {
    _status = status;
    _notify();
  }

  void _notify() {
    if (!_isDisposed) {
      notifyListeners();
    }
  }

  void _schedule(Duration delay) {
    _timer?.cancel();
    if (!_isDisposed) {
      _timer = Timer(delay, sync);
    }
  }

  void _scheduleRetry() {
    final delay = _firstRetry * (1 << _failures.clamp(0, 6));
    _failures += 1;
    _schedule(delay < _maxRetry ? delay : _maxRetry);
  }

  /// 진행 중인 작업이 끝날 때까지 기다린 뒤 멈춘다. 닫힌 DB 를 쓰지 않게 한다.
  Future<void> stop() async {
    _isDisposed = true;
    _timer?.cancel();
    await _running;
  }

  @override
  void dispose() {
    _isDisposed = true;
    _timer?.cancel();
    super.dispose();
  }
}
