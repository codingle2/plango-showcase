import type { Goal, Milestone, Note, PlannerSnapshot, ScheduleItem, SyncInfo } from './types/planner'

export type SyncEntity = 'goals' | 'milestones' | 'schedules' | 'notes'
const ENTITIES: SyncEntity[] = ['goals', 'milestones', 'schedules', 'notes']

interface ItemVersion {
  id: string
  /** 서버에서 마지막으로 받은 버전. 아직 저장한 적이 없으면 0 */
  version: number
}
export type Versioned<Item> = Item & ItemVersion
export type SavedItem = SyncInfo & { id: string }

export interface WorkspaceChanges {
  goals: Array<Versioned<Goal>>
  milestones: Array<Versioned<Milestone>>
  schedules: Array<Versioned<ScheduleItem>>
  notes: Array<Versioned<Note>>
  settings?: Omit<PlannerSnapshot, SyncEntity>
  deleted: Record<SyncEntity, ItemVersion[]>
}

interface BaselineItem {
  version: number
  /** 저장된 내용(JSON). 지운 항목은 null 로 남겨, 실행 취소로 되살릴 때 맞는 버전을 보낸다 */
  content: string | null
}
type BaselineEntities = Record<SyncEntity, Map<string, BaselineItem>>

/** 서버에 마지막으로 저장된 상태. 이 상태와 비교해 바뀐 것만 보낸다 */
export interface SyncBaseline {
  entities: BaselineEntities
  settings: string
}

function pickSettings(snapshot: PlannerSnapshot): Omit<PlannerSnapshot, SyncEntity> {
  return {
    categories: snapshot.categories,
    priorityOptions: snapshot.priorityOptions,
    dailyFocus: snapshot.dailyFocus,
    theme: snapshot.theme,
    accent: snapshot.accent,
    profileName: snapshot.profileName,
    weekStartsOn: snapshot.weekStartsOn,
    notifications: snapshot.notifications,
    showHolidays: snapshot.showHolidays,
    showAnniversaries: snapshot.showAnniversaries,
    introStep: snapshot.introStep,
  }
}

function createEntityBaseline(
  items: Array<{ id: string }>,
  versions: ItemVersion[],
  previous: Map<string, BaselineItem> | undefined,
): Map<string, BaselineItem> {
  const versionById = new Map(versions.map(({ id, version }) => [id, version]))
  const deleted = [...(previous ?? [])].filter(([, item]) => item.content === null)
  const current = items.map((item): [string, BaselineItem] => [
    item.id,
    { version: versionById.get(item.id) ?? 0, content: JSON.stringify(item) },
  ])
  return new Map([...deleted, ...current])
}

/** 서버에서 새로 받은 상태로 기준을 만든다. previous 에서는 지운 항목의 버전만 이어받는다 */
export function createSyncBaseline(
  snapshot: PlannerSnapshot,
  versions: Record<SyncEntity, ItemVersion[]>,
  previous: SyncBaseline | null,
): SyncBaseline {
  const createEntity = (entity: SyncEntity) =>
    createEntityBaseline(snapshot[entity], versions[entity], previous?.entities[entity])
  return {
    entities: {
      goals: createEntity('goals'),
      milestones: createEntity('milestones'),
      schedules: createEntity('schedules'),
      notes: createEntity('notes'),
    },
    settings: JSON.stringify(pickSettings(snapshot)),
  }
}

/** 보내는 동안 화면에서 더 고쳐도 섞이지 않도록 복사본을 만든다 */
function listChanged<Item extends { id: string }>(
  items: Item[],
  baseline: Map<string, BaselineItem>,
): Array<Versioned<Item>> {
  return items.flatMap((item) => {
    const content = JSON.stringify(item)
    const saved = baseline.get(item.id)
    if (saved?.content === content) {
      return []
    }
    const copy: Item = JSON.parse(content)
    return [{ ...copy, version: saved?.version ?? 0 }]
  })
}

function listDeleted(items: Array<{ id: string }>, baseline: Map<string, BaselineItem>): ItemVersion[] {
  const currentIds = new Set(items.map((item) => item.id))
  return [...baseline]
    .filter(([id, saved]) => saved.content !== null && !currentIds.has(id))
    .map(([id, saved]) => ({ id, version: saved.version }))
}

/** 마지막 저장 이후 바뀐 내용. 없으면 null */
export function collectChanges(baseline: SyncBaseline, snapshot: PlannerSnapshot): WorkspaceChanges | null {
  const { entities } = baseline
  const settings = JSON.stringify(pickSettings(snapshot))
  const changes: WorkspaceChanges = {
    goals: listChanged(snapshot.goals, entities.goals),
    milestones: listChanged(snapshot.milestones, entities.milestones),
    schedules: listChanged(snapshot.schedules, entities.schedules),
    notes: listChanged(snapshot.notes, entities.notes),
    settings: settings === baseline.settings ? undefined : JSON.parse(settings),
    deleted: {
      goals: listDeleted(snapshot.goals, entities.goals),
      milestones: listDeleted(snapshot.milestones, entities.milestones),
      schedules: listDeleted(snapshot.schedules, entities.schedules),
      notes: listDeleted(snapshot.notes, entities.notes),
    },
  }
  const hasEntityChange = ENTITIES.some(
    (name) => changes[name].length > 0 || changes.deleted[name].length > 0,
  )
  return hasEntityChange || changes.settings ? changes : null
}

/** 서버가 알려준 변경을 기준에 반영한다. items 는 화면에서 쓰는 모양으로 맞춘 항목 */
export function applyRemoteItems(
  baseline: SyncBaseline,
  items: Record<SyncEntity, Array<{ id: string }>>,
  versions: Record<SyncEntity, SavedItem[]>,
  purged: Record<SyncEntity, string[]>,
): SyncBaseline {
  const applyEntity = (entity: SyncEntity) => {
    const next = new Map(baseline.entities[entity])
    const contents = new Map(items[entity].map((item) => [item.id, JSON.stringify(item)]))
    for (const { id, version, deletedAt } of versions[entity]) {
      next.set(id, { version, content: deletedAt === null ? (contents.get(id) ?? null) : null })
    }
    purged[entity].forEach((id) => next.delete(id))
    return next
  }
  return {
    ...baseline,
    entities: {
      goals: applyEntity('goals'),
      milestones: applyEntity('milestones'),
      schedules: applyEntity('schedules'),
      notes: applyEntity('notes'),
    },
  }
}

/** 화면의 목록에 서버의 변경을 합친다. 여기서 고치고 아직 저장하지 않은 항목은 그대로 둔다 */
export function mergeRemoteItems<Item extends { id: string }>(
  current: Item[],
  baseline: Map<string, { content: string | null }>,
  incoming: Item[],
  removedIds: string[],
): Item[] {
  if (!incoming.length && !removedIds.length) {
    return current
  }
  const incomingById = new Map(incoming.map((item) => [item.id, item]))
  const removed = new Set(removedIds)
  const currentIds = new Set(current.map((item) => item.id))
  const kept = current
    .filter((item) => !removed.has(item.id))
    .map((item) => {
      const next = incomingById.get(item.id)
      return next && baseline.get(item.id)?.content === JSON.stringify(item) ? next : item
    })
  return [...kept, ...incoming.filter((item) => !currentIds.has(item.id))]
}

/** 보낸 내용이 저장된 뒤의 기준. 저장하는 동안 더 바뀐 내용은 다음 저장에서 보내진다 */
export function applySaveResult(
  baseline: SyncBaseline,
  changes: WorkspaceChanges,
  saved: Record<SyncEntity, SavedItem[]>,
): SyncBaseline {
  const applyEntity = (entity: SyncEntity) => {
    const next = new Map(baseline.entities[entity])
    const sent = new Map(
      changes[entity].map(({ version: _, ...content }) => [content.id, JSON.stringify(content)]),
    )
    for (const { id, version, deletedAt } of saved[entity]) {
      const content = sent.get(id) ?? next.get(id)?.content ?? null
      next.set(id, { version, content: deletedAt === null ? content : null })
    }
    return next
  }
  return {
    entities: {
      goals: applyEntity('goals'),
      milestones: applyEntity('milestones'),
      schedules: applyEntity('schedules'),
      notes: applyEntity('notes'),
    },
    settings: changes.settings ? JSON.stringify(changes.settings) : baseline.settings,
  }
}
