import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { localDay } from '@/lib/dates'
import { db } from '@/services/db'
import { syncPlanReminders } from '@/services/reminders'
import type { PlanDate, WeeklyPlan } from '@/types/training'

export const UPCOMING_DAYS = 14

export const usePlanStore = defineStore('plan', () => {
  const plan = ref<WeeklyPlan>({ startsOn: null, days: [] })
  /** The next days from today, with skips and swaps applied. */
  const upcoming = ref<PlanDate[]>([])

  const { status, error, load } = useLoader(async () => {
    const [saved, dates] = await Promise.all([db.planGet(), db.planDates(localDay(), UPCOMING_DAYS)])
    plan.value = saved
    upcoming.value = dates
  })

  async function change(action: Promise<void>): Promise<void> {
    await action
    await load()
    void syncPlanReminders()
  }

  return {
    plan,
    upcoming,
    status,
    error,
    load,
    save: (next: WeeklyPlan) => change(db.planSave(next)),
    skip: (date: string) => change(db.planSkip(date)),
    swap: (date: string, routineId: number) => change(db.planSwap(date, routineId)),
    undo: (date: string) => change(db.planClearChange(date)),
  }
})
