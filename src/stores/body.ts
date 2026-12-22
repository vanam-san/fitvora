import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { localDay } from '@/lib/dates'
import { db } from '@/services/db'
import { syncCheckInReminders } from '@/services/reminders'
import type { MeasurementGoal, MeasurementInput, MeasurementType } from '@/types/body'

/** Measurements with their newest values, read from SQLite and reloaded after every change. */
export const useBodyStore = defineStore('body', () => {
  const types = ref<MeasurementType[]>([])
  const { status, error, load } = useLoader(async () => {
    types.value = await db.measurementTypes()
  })

  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await load()
    return result
  }

  /** A weigh-in moves the next check-in, so the reminders follow every change of a value. */
  async function changeEntry<T>(action: Promise<T>): Promise<T> {
    const result = await change(action)
    void syncCheckInReminders()
    return result
  }

  return {
    types,
    weight: computed(() => types.value.find((t) => t.key === 'weight')),
    status,
    error,
    load,
    saveType: (id: number | null, name: string, unit: string) => change(db.measurementTypeSave(id, name, unit)),
    showType: (id: number, visible: boolean) => change(db.measurementTypeShow(id, visible)),
    reorderTypes: (ids: number[]) => change(db.measurementTypeReorder(ids)),
    removeType: (id: number) => change(db.measurementTypeDelete(id)),
    setGoal: (id: number, goal: MeasurementGoal | null) => change(db.measurementGoalSet(id, goal, localDay())),
    addEntry: (typeId: number, input: MeasurementInput) => changeEntry(db.measurementAdd(typeId, input)),
    updateEntry: (id: number, input: MeasurementInput) => changeEntry(db.measurementUpdate(id, input)),
    removeEntry: (id: number) => changeEntry(db.measurementDelete(id)),
  }
})
