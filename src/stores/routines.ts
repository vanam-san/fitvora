import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { db } from '@/services/db'
import { syncPlanReminders } from '@/services/reminders'
import type { RoutineInput, RoutineSummary } from '@/types/training'

export const useRoutinesStore = defineStore('routines', () => {
  const routines = ref<RoutineSummary[]>([])
  const { status, error, load } = useLoader(async () => {
    routines.value = await db.routineList()
  })

  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await load()
    // Reminders name the routine, and deleting one can turn training days into rest days.
    void syncPlanReminders()
    return result
  }

  return {
    routines,
    status,
    error,
    load,
    save: (id: number | null, input: RoutineInput) => change(db.routineSave(id, input)),
    duplicate: (id: number) => change(db.routineDuplicate(id)),
    remove: (id: number) => change(db.routineDelete(id)),
    reorder: (ids: number[]) => change(db.routineReorder(ids)),
  }
})
