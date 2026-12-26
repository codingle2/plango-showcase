<script setup lang="ts">
import { computed } from 'vue'
import ScheduleCard from '@/entities/schedule/ui/ScheduleCard.vue'
import { useScheduleActions } from '../model/useScheduleActions'
import { useScheduleEditor } from '../model/useScheduleEditor'
import { usePlanGoStore } from '@/entities/planner/model/usePlanGoStore'
import type { ScheduleItem } from '@/shared/api/types/planner'

/** 일정 카드에 분류·목표 정보와 버튼 동작을 연결한다 */
const props = defineProps<{
  item: ScheduleItem
  showDate?: boolean
  /** 마일스톤 화면처럼 소속이 분명한 곳에서는 목표 표시를 숨긴다 */
  hideGoal?: boolean
  sortable?: boolean
  dragging?: boolean
}>()
const emit = defineEmits<{
  dragStart: [id: string, event: PointerEvent]
  moveStep: [id: string, delta: -1 | 1]
}>()

const planner = usePlanGoStore()
const { toggleDone, postpone, remove, togglePin, updateSubtask } = useScheduleActions()
const { openScheduleEdit } = useScheduleEditor()

const category = computed(() => planner.categories.find((option) => option.id === props.item.category))
const priority = computed(() => planner.priorityOptions.find((option) => option.id === props.item.priority))
const goal = computed(() => {
  if (props.hideGoal) {
    return undefined
  }
  return planner.goals.find((entry) => entry.id === props.item.goalId)
})
const milestone = computed(() => planner.milestones.find((entry) => entry.id === props.item.milestoneId))
</script>

<template>
  <ScheduleCard
    :item="item"
    :category="category"
    :priority="priority"
    :goal="goal"
    :milestone="milestone"
    :show-date="showDate"
    :sortable="sortable"
    :dragging="dragging"
    @toggle-done="toggleDone"
    @postpone="postpone"
    @toggle-pin="togglePin"
    @edit="openScheduleEdit"
    @remove="remove"
    @update-subtask="updateSubtask"
    @drag-start="(id, event) => emit('dragStart', id, event)"
    @move-step="(id, delta) => emit('moveStep', id, delta)"
  />
</template>
