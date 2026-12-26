import { isDeepStrictEqual } from 'node:util'
import { WORKSPACE_ENTITIES, type PreviousState, type WorkspaceEntity } from './workspace.repository.js'
import type { WorkspaceChanges } from './workspace.schema.js'

export type EntityChanges = Omit<WorkspaceChanges, 'baseRevision' | 'templateImport'>

export interface VersionConflict {
  entity: WorkspaceEntity
  id: string
  /** 서버의 지금 버전. 이미 영구 삭제된 항목이면 null */
  version: number | null
}

/**
 * 보낸 버전과 저장된 버전이 다른 항목들.
 * 이미 지워진 항목을 또 지우는 것은 결과가 같으므로 충돌로 보지 않는다.
 */
export function findVersionConflicts(changes: EntityChanges, previous: PreviousState): VersionConflict[] {
  return WORKSPACE_ENTITIES.flatMap((entity) => {
    const stored = previous[entity]
    const changed = changes[entity].filter((item) => (stored.get(item.id)?.version ?? 0) !== item.version)
    const deleted = changes.deleted[entity].filter((item) => {
      const current = stored.get(item.id)
      return current !== undefined && !current.isDeleted && current.version !== item.version
    })
    return [...changed, ...deleted].map(({ id }) => ({
      entity,
      id,
      version: stored.get(id)?.version ?? null,
    }))
  })
}

/** 보낸 내용이 이미 저장된 내용과 같은지. 저장은 됐는데 응답만 못 받아 다시 보낸 요청이 여기에 해당한다 */
export function isAlreadySaved(
  { version: _, ...sent }: { version: number } & Record<string, unknown>,
  stored: Record<string, unknown> | undefined,
): boolean {
  if (!stored || stored.deletedAt !== null) {
    return false
  }
  return Object.entries(sent).every(([field, value]) =>
    isDeepStrictEqual(value ?? null, stored[field] ?? null),
  )
}
