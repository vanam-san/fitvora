import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { localDay } from '@/lib/dates'
import { db } from '@/services/db'
import type { StepDay, StepStatus } from '@/types/steps'

const FIRST_DAY = '2000-01-01'
const NO_COUNTER: StepStatus = {
  available: false, on: false, allowed: false, paused: false, pausedUntilMs: null, interruptedMs: null, batteryUnrestricted: false,
}

/** The step counter and every day it counted. */
export const useStepsStore = defineStore('steps', () => {
  const counter = ref<StepStatus>({ ...NO_COUNTER })
  const days = ref<StepDay[]>([])
  const today = ref(localDay())

  let running: Promise<void> | null = null
  const loader = useLoader(async () => {
    const day = localDay()
    counter.value = await db.stepsSync(day)
    days.value = await db.stepsDays(FIRST_DAY, day)
    today.value = day
  })
  /** Take over what was counted. Calls while one is running share its result. */
  function sync(): Promise<void> {
    running ??= loader.load().finally(() => (running = null))
    return running
  }
  /** After a change: a run that began before it does not count. */
  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await running
    await sync()
    return result
  }

  return {
    counter,
    days,
    today,
    todaySteps: computed(() => days.value.find((d) => d.date === today.value)?.steps ?? 0),
    status: loader.status,
    error: loader.error,
    sync,
    /** False when the permission was refused. */
    turn: (on: boolean) => change(db.stepsTurn(on)),
    pause: (untilMs: number | null) => change(db.stepsPause(true, untilMs)),
    resume: () => change(db.stepsPause(false, null)),
    dismiss: () => change(db.stepsDismiss()),
    /** Null goes back to the counted steps. */
    correct: (day: string, steps: number | null) => change(db.stepsCorrect(day, steps, localDay())),
  }
})
