import { defineStore } from 'pinia'
import { computed, markRaw, ref, watch } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { useWorkoutEditor } from '@/composables/useWorkoutEditor'
import { localDay } from '@/lib/dates'
import { supersetRange } from '@/lib/superset'
import { db } from '@/services/db'
import { reportError } from '@/services/errors'
import { runtimePlatform } from '@/services/native'
import { cancelRestAlert, playRestAlert, prepareRestSound, scheduleRestAlert } from '@/services/restAlert'
import { useSettingsStore } from '@/stores/settings'

/** While the app is open it takes over from the notification this long before the rest ends. */
const TAKE_OVER_MS = 1500
/** An end noticed later than this was missed in the background: the notification announced it. */
const LATE_MS = 2000

/** The workout in progress and its rest timer. */
export const useWorkoutStore = defineStore('workout', () => {
  const prefs = useSettingsStore()
  const editor = markRaw(useWorkoutEditor())
  const active = computed(() => editor.meta.value !== null)

  // ------------------------------------------------------------ rest timer

  const restEndsAt = ref<number | null>(null)
  /** Length of the current rest, for the progress bar. */
  const restLength = ref(0)
  let next = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue: Promise<unknown> = Promise.resolve()
  /** Native calls run one after the other, so a late one never undoes a newer one. */
  const enqueue = (call: () => Promise<unknown>) => {
    queue = queue.then(call).catch((e) => reportError(e, 'Setting the rest timer failed'))
  }

  const visible = () => document.visibilityState === 'visible'

  /** On a computer there is no notification, so the app itself also alerts behind other windows. */
  const alertsHere = () => visible() || runtimePlatform() !== 'android'

  /** Wait for the end. The notification stays set until just before it, in case the app is closed. */
  function arm() {
    clearTimeout(timer)
    const endsAt = restEndsAt.value
    if (endsAt === null) return
    timer = setTimeout(() => {
      const inApp = alertsHere() && Date.now() < endsAt + LATE_MS
      if (visible()) enqueue(cancelRestAlert)
      timer = setTimeout(() => {
        clearRest()
        if (inApp) playRestAlert(prefs.settings)
      }, Math.max(0, endsAt - Date.now()))
    }, Math.max(0, endsAt - Date.now() - TAKE_OVER_MS))
  }

  /** Forget the rest without touching the notification. */
  function clearRest() {
    clearTimeout(timer)
    restEndsAt.value = null
    const id = editor.meta.value?.id
    if (id !== undefined) enqueue(() => db.workoutRest(id, null))
  }

  function schedule() {
    const endsAt = restEndsAt.value
    if (endsAt !== null) enqueue(() => scheduleRestAlert(endsAt, next, prefs.settings))
  }

  function setRest(endsAt: number) {
    const id = editor.meta.value?.id
    if (id === undefined || editor.meta.value?.status !== 'active') return
    restEndsAt.value = endsAt
    arm()
    enqueue(() => db.workoutRest(id, endsAt))
    schedule()
  }

  function startRest(seconds: number) {
    if (seconds <= 0) return
    prepareRestSound()
    const item = editor.list.value.items.find((e) => e.sets.some((s) => !s.done))
    next = item ? `Next: ${item.name}` : 'All sets are done'
    restLength.value = seconds
    setRest(Date.now() + seconds * 1000)
  }

  function skipRest() {
    if (restEndsAt.value === null) return
    clearRest()
    enqueue(cancelRestAlert)
  }

  function adjustRest(seconds: number) {
    if (restEndsAt.value === null) return
    const endsAt = restEndsAt.value + seconds * 1000
    if (endsAt <= Date.now()) return skipRest()
    restLength.value = Math.max(restLength.value + seconds, Math.ceil((endsAt - Date.now()) / 1000))
    setRest(endsAt)
  }

  /** Continue the rest of a workout read from the database; one that is over ends quietly. */
  function resumeRest(endsAt: number | null) {
    if (endsAt === null) return
    if (endsAt <= Date.now()) {
      clearRest()
      enqueue(cancelRestAlert)
      return
    }
    restLength.value = Math.ceil((endsAt - Date.now()) / 1000)
    setRest(endsAt)
  }

  /** The app is in front again: remove the notification of a rest that ended meanwhile. */
  function onReturn() {
    if (active.value && restEndsAt.value === null) enqueue(cancelRestAlert)
  }

  // The notification's sound and vibration are fixed once it is scheduled.
  watch(() => [prefs.settings.restNotify, prefs.settings.restSound, prefs.settings.restVibrate], schedule)

  /**
   * Save a set that was just marked done and start the rest. In a superset the rest starts
   * when every exercise has done this round.
   */
  function onSetDone(exercise: number, set: number) {
    void editor.flush()
    if (!prefs.settings.restAutoStart) return
    const [first, final] = supersetRange(editor.list.value, exercise)
    const round = editor.list.value.items.slice(first, final + 1)
    if (round.every((e) => e.sets[set]?.done ?? true)) startRest(round.at(-1)!.restSeconds ?? prefs.settings.restSeconds)
  }

  // ------------------------------------------------------------ workout

  const { status, error, load } = useLoader(async () => {
    // Already open: what is on screen may be newer than the database.
    if (active.value) return
    const workout = (await db.workoutCurrent()) ?? null
    // Another page may have asked at the same time.
    if (active.value) return
    editor.set(workout)
    if (workout) resumeRest(workout.restEndsAtMs)
  })

  async function open(started: Promise<unknown>) {
    await started
    await load()
  }

  async function saved(): Promise<number> {
    const id = editor.meta.value!.id
    if (!(await editor.flush())) throw new Error(editor.saveError.value ?? 'The workout could not be saved.')
    return id
  }

  async function setPaused(paused: boolean) {
    const id = editor.meta.value!.id
    await db.workoutPause(id, paused)
    if (paused) skipRest()
    const { elapsedMs, resumedAtMs, status: s } = await db.workoutGet(id)
    editor.meta.value = { ...editor.meta.value!, elapsedMs, resumedAtMs, status: s }
  }

  return {
    editor,
    active,
    status,
    error,
    load,
    restEndsAt,
    restLength,
    startRest,
    skipRest,
    adjustRest,
    onReturn,
    onSetDone,
    start: (routineId: number | null) => open(db.workoutStart(routineId, localDay())),
    startPlanned: (id: number) => open(db.workoutStartPlanned(id, localDay())),
    setPaused,
    /** Finish and close the workout; resolves to its id. */
    async finish(): Promise<number> {
      const id = await saved()
      await db.workoutFinish(id)
      skipRest()
      editor.set(null)
      return id
    },
    async discard() {
      const id = editor.meta.value!.id
      // A save that is still running must not fail on the deleted workout.
      await editor.flush()
      await db.workoutDelete(id)
      skipRest()
      editor.set(null)
    },
  }
})
