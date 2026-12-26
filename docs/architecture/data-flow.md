# Data Flow

같은 일정 데이터라도 Web, Admin, Mobile이 다루는 방법은 다릅니다. 이 문서는 네 가지 흐름을 **구현된 코드 기준**으로 설명합니다.

```mermaid
flowchart LR
  subgraph W["Web: 온라인 우선"]
    WebStore["Pinia<br/>메모리"] --> Diff["마지막 저장과 비교"]
  end
  subgraph A["Admin: 조회와 조치"]
    Query["주소에 담은<br/>조회 조건"]
    Action["사유를 적은<br/>변경 요청"]
  end
  subgraph M["Mobile: Offline-First"]
    Store["화면 상태"] --> Items[("일정 데이터<br/>SQLite")]
    Store --> Outbox[("Outbox<br/>SQLite")]
    Outbox --> Sync["Sync Service"]
    Sync --> Items
  end
  API["Server<br/>검증 · 규칙 · 트랜잭션"]
  DB[("PostgreSQL")]
  Diff -- "바뀐 항목" --> API
  Query --> API
  Action --> API
  Sync <-- "보내고, 바뀐 것만 받기" --> API
  API <--> DB
```

원본: [data-flow.mmd](../diagrams/data-flow.mmd)

## 1. Web → Server → Database

`구현됨`

사용자가 일정을 고치면 화면이 먼저 바뀌고, 저장은 뒤에서 일어납니다.

```mermaid
flowchart LR
  Edit["화면에서 수정"] --> Wait["0.5초 기다림"]
  Wait --> Diff["마지막 저장과 비교"]
  Diff -- "바뀐 항목만" --> Send["한 요청으로 저장"]
  Send -- "성공" --> Base["비교 기준 갱신"]
  Send -- "서버가 거절" --> Restore["저장된 상태로 되돌리고 안내"]
  Send -- "연결 끊김" --> Retry["5초 뒤 다시 시도"]
  Retry -- "보냈던 내용 그대로" --> Send
```

- 비교 기준(baseline)은 서버가 마지막으로 확인해 준 상태입니다. 지금 화면과 기준의 차이가 곧 보낼 내용입니다. ([코드](../../examples/web/workspaceSyncService.ts))
- 저장하는 동안 더 고친 내용은 다음 비교에서 발견됩니다. 저장은 한 번에 하나씩 차례로 보냅니다.
- 응답을 받지 못했으면 **보냈던 내용을 그대로** 다시 보냅니다. 새로 비교한 내용을 보내면 앞의 저장이 성공했는지 구분하기 어려워집니다.
- 남은 변경이 있을 때 창을 닫으려 하면 브라우저가 경고합니다.

서버에서 받은 뒤의 처리는 [Server Architecture](server-architecture.md#트랜잭션과-데이터-일관성)에 있습니다.

## 2. Admin → Server → Database

`구현됨`

관리자 화면은 조회와 조치를 나눕니다.

```mermaid
sequenceDiagram
  actor O as 운영자
  participant A as Admin
  participant S as Server
  participant DB as PostgreSQL
  O->>A: 검색 조건 선택
  A->>A: 조건을 주소에 기록
  A->>S: 조건과 쪽 번호로 조회
  S->>DB: 전체 개수와 한 쪽 조회
  S-->>A: 목록
  O->>A: 사유를 적고 조치
  A->>S: 변경 요청
  S->>S: 접근 여부와 현재 상태 확인
  S->>DB: 변경 + 처리 기록 (한 트랜잭션)
  S-->>A: 바뀐 결과
```

- 자동 저장을 쓰지 않습니다. 다른 사람에게 영향을 주는 변경이므로 의도를 확인한 뒤 보냅니다.
- 처리 기록이 저장되지 않으면 변경도 취소됩니다.
- 상세 화면은 서버가 돌려준 결과로 갱신합니다. 저장한 뒤 다시 조회하지 않습니다.

## 3. Mobile → Local Database

`구현됨`

앱에서 저장은 **기기 안에서 끝납니다.** 연결 여부를 확인하지 않습니다.

```mermaid
sequenceDiagram
  actor U as 사용자
  participant UI as 화면
  participant P as PlannerStore
  participant L as SQLite
  U->>UI: 일정 완료 체크
  UI->>P: 변경 요청
  P->>P: 하루 한도, 목표 기간 확인
  P-->>UI: 바로 반영
  P->>L: 일정 데이터 + Outbox (한 트랜잭션)
  L-->>P: 저장됨
  P->>P: 동기화 예약
```

앱을 다시 열면 SQLite의 내용을 먼저 보여주고, 서버와 맞추는 일은 그 뒤에 시작합니다.

## 4. Mobile ↔ Server 동기화

`구현됨`

```mermaid
sequenceDiagram
  participant App as Mobile
  participant Local as SQLite
  participant API as Server
  participant DB as PostgreSQL
  Note over App,API: 연결이 돌아옴
  App->>Local: 보낼 수 있는 변경 읽기
  App->>API: 변경 묶음 (requestId, 항목별 version)
  API->>DB: 사용자 단위로 차례 세우기, 버전과 규칙 확인
  API->>DB: 한 트랜잭션으로 저장
  API-->>App: 새 version과 revision
  App->>Local: version 기록, Outbox에서 제거
  App->>API: 마지막 revision 이후의 변경 요청
  API-->>App: 바뀐 항목, 영구 삭제된 id
  App->>Local: 반영 (보내지 않은 수정이 있는 항목은 화면을 바꾸지 않음)
```

### 두 기기가 같은 일정을 고쳤을 때

```mermaid
sequenceDiagram
  participant A as Mobile
  participant API as Server
  participant B as Web
  Note over A,B: 두 기기 모두 version 3을 보고 있음
  B->>API: version 3을 기준으로 수정
  API-->>B: 저장됨, version 4
  A->>API: version 3을 기준으로 수정
  API->>API: 저장된 version은 4, 내용도 다름
  API-->>A: 409 충돌, 현재 version 4
  Note over A: 두 내용을 모두 보관하고 사용자에게 묻는다
  alt 내 것을 남김
    A->>API: version 4를 기준으로 다시 전송
    API-->>A: 저장됨, version 5
  else 다른 기기의 것을 남김
    A->>A: 서버에서 받은 내용으로 되돌림
  end
```

충돌이 하나라도 있으면 요청 전체를 저장하지 않습니다. 함께 바뀌어야 하는 항목이 일부만 저장되는 일을 막습니다. ([서버의 충돌 판정](../../examples/server/version-check.ts))

### 실패의 종류에 따라 다르게 대응하기

| 상황 | 앱의 대응 | 사용자에게 보이는 것 |
| --- | --- | --- |
| 연결 끊김, 서버 오류 | 간격을 늘리며 자동 재시도 | 동기화 대기 상태 |
| 저장됐지만 응답을 잃음 | 같은 `requestId`로 재전송. 서버가 처음 결과를 돌려준다 | 없음 |
| 버전 충돌 | 해당 항목과 이어진 변경만 멈춤 | 두 내용을 비교하고 선택 |
| 규칙 위반 (한도 초과 등) | 재시도하지 않음 | 이유와 취소 방법 |
| 로그인 만료 | 변경을 기기에 남겨 둠 | 다시 로그인 안내 |
| 너무 오래 동기화하지 않음 | 전체를 다시 받고 Outbox는 유지 | 없음 |

## Web과 Mobile은 어떻게 다른가

**저장 API는 하나**이고, 클라이언트의 전략만 다릅니다.

| | Web | Mobile |
| --- | --- | --- |
| 화면이 읽는 곳 | 메모리(Pinia) | 메모리. 원본은 기기의 SQLite |
| 저장이 끝나는 시점 | 서버가 응답했을 때 | SQLite에 썼을 때 |
| 보낼 변경을 찾는 방법 | 마지막 저장과 **비교** | 고칠 때 Outbox에 **기록** |
| 재전송을 알아보는 방법 | 서버의 내용 비교 | `requestId` + 내용 비교 |
| 연결이 없을 때 | 창이 열려 있는 동안 재시도 | 앱을 껐다 켜도 이어서 전송 |
| 충돌하면 | 서버의 최신 내용으로 바꾸고 안내 | 두 내용을 보여주고 선택 |
| 다른 기기의 변경 받기 | 전체 데이터 | 바뀐 것만 |
| 기기에 남는 개인 데이터 | 없음 | 로그아웃할 때까지 보관 |

차이는 환경에서 나옵니다. 브라우저는 공용 컴퓨터일 수 있고 대개 연결된 채로 씁니다. 휴대폰은 개인 기기이고 연결이 자주 끊깁니다. 비용도 다릅니다. Web은 충돌했을 때 **아직 저장하지 못한 수정을 잃을 수 있고**, Mobile은 구현과 테스트가 훨씬 복잡합니다.

## 만들지 않은 흐름

| 흐름 | 상태 |
| --- | --- |
| 다른 기기의 변경을 바로 보여주는 실시간 수신 | 만들지 않음. 필요해지는 조건은 [다시 볼 결정](../decisions/technical-decisions.md#revisit)에 정리 |
| Web에서도 바뀐 것만 받기 | 부분 구현. 휴지통 복구에만 적용. 나머지는 설계 예정 |
| 앱이 꺼져 있을 때의 백그라운드 동기화 | 만들지 않음 |
