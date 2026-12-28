import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import { localDay } from '@/lib/dates'
import { emptySet } from '@/lib/workout'
import { buildRoutes } from '@/router/routes'
import { __resetRestAlertForTests } from '@/services/restAlert'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import { useWorkoutStore } from '@/stores/workout'
import type { ExerciseType, Workout, WorkoutExercise, WorkoutInput } from '@/types/training'
import { NO_STEPS } from './ipcDefaults'

vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => 'android', log: async () => {} }))

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([import('@/pages/today/TodayPage.vue'), import('@/pages/history/WorkoutPage.vue')])
}, 60_000)

type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}
let stored: Workout | null = null
let visibility: DocumentVisibilityState = 'visible'

const exercise = (id: number, name: string, exerciseType: ExerciseType, change: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  id, exerciseId: id, name, exerciseType, supersetGroup: null, restSeconds: null, notes: '',
  sets: [{ ...emptySet(), reps: exerciseType === 'weight_reps' ? 8 : null }, { ...emptySet(), reps: exerciseType === 'weight_reps' ? 8 : null }],
  ...change,
})
const workout = (change: Partial<Workout> = {}): Workout => ({
  id: 9, name: 'Push', routineId: 4, date: localDay(), status: 'active', notes: '', startedAtMs: Date.now(), completedAtMs: null,
  elapsedMs: 0, resumedAtMs: Date.now(), restEndsAtMs: null,
  exercises: [exercise(1, 'Bench', 'weight_reps'), exercise(3, 'Plank', 'time')],
  ...change,
})
const planDay = { date: localDay(), routineId: 4, routineName: 'Push', colour: null, plannedName: 'Push', change: null }

beforeEach(() => {
  localStorage.clear()
  __resetStorageForTests()
  __resetRestAlertForTests()
  setActivePinia(createPinia())
  calls = []
  stored = null
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true })
  replies = {
    ...NO_STEPS,
    exercise_library: { categories: [], exercises: [] },
    routine_list: [
      { id: 4, name: 'Push', exerciseCount: 2, setCount: 6, colour: null },
      { id: 5, name: 'Pull', exerciseCount: 2, setCount: 6, colour: null },
    ],
    plan_get: { startsOn: '2027-01-04', days: [] },
    plan_dates: [planDay],
    workout_overview: [],
    workout_last: [{ exerciseId: 1, date: '2027-01-01', sets: [{ ...emptySet(), weightKg: 60, reps: 8, done: true }] }],
    workout_records: [],
    statistics_range: { training: [], categories: [], food: [], weights: [] },
    goal_list: { exercises: [], targets: { workoutsPerWeek: null, calories: null, protein: null, carbohydrates: null, fat: null, fibre: null, stepsPerDay: null } },
    measurement_types: [],
    'plugin:notification|permission_state': { permissionState: 'granted' },
  }
  mockIPC((cmd, args) => {
    const a = args as Args
    calls.push([cmd, structuredClone(a)])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    if (reply !== undefined) return reply
    if (cmd === 'workout_current') return stored?.status === 'active' || stored?.status === 'paused' ? structuredClone(stored) : null
    if (cmd === 'workout_get') return structuredClone(stored)
    if (cmd === 'workout_start') stored = workout()
    if (cmd === 'workout_save') return (a.input as WorkoutInput).exercises.map((e, i) => e.id ?? 100 + i)
    if (cmd === 'workout_finish') stored = { ...stored!, status: 'completed', elapsedMs: 60_000, resumedAtMs: null }
    if (cmd === 'workout_pause') stored = { ...stored!, status: a.paused ? 'paused' : 'active', resumedAtMs: a.paused ? null : Date.now() }
  })
})
enableAutoUnmount(afterEach)
afterEach(async () => {
  settleConfirm(false)
  useWorkoutStore().editor.set(null)
  useWorkoutStore().skipRest()
  vi.useRealTimers()
  await flushPromises()
  clearMocks()
  vi.restoreAllMocks()
})

const ran = (name: string) => calls.filter(([cmd]) => cmd.endsWith(name)).map(([, args]) => args)
const lastSave = () => ran('workout_save').at(-1)!.input as WorkoutInput

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.find('[aria-label=Loading]').exists() || w.html().length < 20).toBe(false))
  await flushPromises()
  const button = (text: string) => w.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()) === text)!
  const field = (label: string) => w.find(`input[aria-label="${label}"]`)
  return { w, router, button, field }
}

describe('today', () => {
  it('starts the planned routine and opens the log', async () => {
    const { w, button } = await open('/')
    expect(w.text()).toContain('Weekly plan')
    await button('Start').trigger('click')
    await flushPromises()
    expect(ran('workout_start')).toEqual([{ routineId: 4, today: localDay() }])
    expect(w.text()).toContain('0 of 4 sets done')
    expect(w.text()).toContain('60 kg × 8')
  })

  it('offers other routines, an empty workout and earlier workouts', async () => {
    replies.workout_overview = [
      { id: 21, name: 'Copy', routineId: null, date: '2027-01-09', status: 'planned', elapsedMs: 0, exerciseCount: 1, setCount: 3, colour: null },
      { id: 20, name: 'Morning', routineId: 4, date: localDay(), status: 'completed', elapsedMs: 60_000, exerciseCount: 1, setCount: 1, colour: null },
    ]
    const { w, button } = await open('/')
    expect(w.text()).toContain('Done for today')
    expect(w.findAll('a').map((a) => a.attributes('href'))).toEqual(['/history/21', '/statistics', '/body', '/steps', '/nutrition', '/history/20'])
    await button('Start Pull').trigger('click')
    expect(ran('workout_start')).toMatchObject([{ routineId: 5 }])
  })

  it('shows why loading failed', async () => {
    replies.workout_overview = new Error('disk full')
    const { w } = await open('/')
    expect(w.find('[role=alert]').text()).toContain('disk full')
  })
})

describe('logging', () => {
  it('stores what is typed in kilograms and refuses an empty set', async () => {
    stored = workout()
    useSettingsStore().settings.weightUnit = 'lb'
    const { w, button, field } = await open('/')
    await field('Bench, set 1, weight in lb').setValue('100')
    await button('Bench, set 1 done').trigger('click')
    await button('Plank, set 1 done').trigger('click')
    await flushPromises()
    const [bench, plank] = lastSave().exercises
    expect(bench!.sets[0]).toMatchObject({ weightKg: 45.359237, reps: 8, done: true })
    expect(plank!.sets[0]!.done).toBe(false)
    expect(w.text()).toContain('1 of 4 sets done')
    await field('Plank, set 1, time in minutes and seconds').setValue('130')
    await button('Plank, set 1 done').trigger('click')
    await flushPromises()
    expect(lastSave().exercises[1]!.sets[0]).toMatchObject({ durationSeconds: 90, done: true })
  })

  it('takes a set back when its result is cleared', async () => {
    stored = workout()
    const { button, field } = await open('/')
    await button('Bench, set 1 done').trigger('click')
    expect(button('Bench, set 1 done').attributes('aria-pressed')).toBe('true')
    await field('Bench, set 1, reps').setValue('')
    expect(button('Bench, set 1 done').attributes('aria-pressed')).toBe('true')
    await field('Bench, set 1, reps').trigger('focusout')
    expect(button('Bench, set 1 done').attributes('aria-pressed')).toBe('false')
  })

  it('keeps the changes on screen when saving fails, and tries again', async () => {
    stored = workout()
    const { w, button, field } = await open('/')
    replies.workout_save = new Error('disk full')
    await field('Bench, set 1, reps').setValue('9')
    await button('Bench, set 1 done').trigger('click')
    await flushPromises()
    expect(w.find('[role=alert]').text()).toContain('Not saved: disk full')
    expect((field('Bench, set 1, reps').element as HTMLInputElement).value).toBe('9')
    delete replies.workout_save
    await button('Try again').trigger('click')
    await flushPromises()
    expect(w.find('[role=alert]').exists()).toBe(false)
    expect(lastSave().exercises[0]!.sets[0]!.reps).toBe(9)
  })

  it('saves when the app goes to the background', async () => {
    stored = workout()
    const { field } = await open('/')
    await field('Bench, set 2, reps').setValue('6')
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(lastSave().exercises[0]!.sets[1]!.reps).toBe(6)
  })

  it('gives a new exercise its id so that it is added once', async () => {
    stored = workout({ exercises: [] })
    await open('/')
    const { editor } = useWorkoutStore()
    await editor.add([{ id: 1, name: 'Bench', exerciseType: 'weight_reps' } as never])
    await editor.flush()
    editor.name.value = 'Renamed'
    await editor.flush()
    const saves = ran('workout_save').map((a) => (a.input as WorkoutInput).exercises[0]!)
    expect(saves.map((e) => e.id)).toEqual([null, 100])
    expect(saves[0]!.sets).toMatchObject([{ weightKg: 60, reps: 8, done: false }])
  })

  it('asks before removing open sets, then shows the summary with records', async () => {
    stored = workout()
    replies.workout_records = [{ exerciseName: 'Bench', exerciseType: 'weight_reps', value: 62.5 }]
    const { w, router, button } = await open('/')
    await button('Bench, set 1 done').trigger('click')
    await button('Finish').trigger('click')
    expect(confirmState.description).toContain('3 sets are not done')
    settleConfirm(true)
    await vi.waitFor(() => expect(w.text()).toContain('New records'))
    expect(router.currentRoute.value.path).toBe('/history/9')
    expect(w.text()).toContain('62.5 kg')
    expect(ran('workout_finish')).toEqual([{ id: 9 }])
  })

  it('pauses and resumes', async () => {
    stored = workout()
    const { w, button } = await open('/')
    await button('Pause workout').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Paused')
    await button('Resume workout').trigger('click')
    await flushPromises()
    expect(ran('workout_pause').map((a) => a.paused)).toEqual([true, false])
    expect(w.text()).not.toContain('Paused')
  })
})

describe('rest timer', () => {
  /** Load the workout without a page, with a clock the test controls. */
  async function session(change: Partial<Workout> = {}) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    stored = workout(change)
    const store = useWorkoutStore()
    await store.load()
    await flush()
    return store
  }
  const flush = () => vi.advanceTimersByTimeAsync(0)
  const items = () => useWorkoutStore().editor.list.value.items
  const shown = () => ran('|show') as { title: string; body: string; channelId: string; schedule: { at: { date: Date } } }[]

  it('starts after a set and plans a notification for its end', async () => {
    const store = await session({ exercises: [exercise(1, 'Bench', 'weight_reps', { restSeconds: 120 })] })
    const end = Date.now() + 120_000
    items()[0]!.sets[0]!.done = true
    store.onSetDone(0, 0)
    await flush()
    expect(store.restEndsAt).toBe(end)
    expect(ran('workout_rest')).toEqual([{ id: 9, endsAt: end }])
    expect(shown()).toMatchObject([{ body: 'Next: Bench', channelId: 'rest-sound-vibrate' }])
    expect(new Date(shown()[0]!.schedule.at.date).getTime()).toBe(end)
  })

  it('uses the default rest, and none when automatic start is off or the rest is 0', async () => {
    const store = await session({ exercises: [exercise(1, 'Bench', 'weight_reps'), exercise(2, 'Dip', 'weight_reps', { restSeconds: 0 })] })
    items().forEach((e) => (e.sets[0]!.done = true))
    store.onSetDone(1, 0)
    expect(store.restEndsAt).toBeNull()
    store.onSetDone(0, 0)
    expect(store.restEndsAt).toBe(Date.now() + 90_000)
    store.skipRest()
    useSettingsStore().settings.restAutoStart = false
    store.onSetDone(0, 0)
    expect(store.restEndsAt).toBeNull()
  })

  it('waits for the whole round of a superset', async () => {
    const store = await session({
      exercises: [exercise(1, 'Bench', 'weight_reps', { supersetGroup: 1, restSeconds: 60 }), exercise(2, 'Row', 'weight_reps', { supersetGroup: 1, restSeconds: 60 })],
    })
    items()[0]!.sets[0]!.done = true
    store.onSetDone(0, 0)
    expect(store.restEndsAt).toBeNull()
    items()[1]!.sets[0]!.done = true
    store.onSetDone(1, 0)
    expect(store.restEndsAt).toBe(Date.now() + 60_000)
  })

  it('alerts in the app instead of by notification while it is open', async () => {
    const store = await session()
    store.startRest(60)
    await vi.advanceTimersByTimeAsync(58_000)
    expect(ran('|cancel')).toEqual([])
    await vi.advanceTimersByTimeAsync(1000)
    expect(ran('|cancel')).toEqual([{ notifications: [1] }])
    expect(navigator.vibrate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(navigator.vibrate).toHaveBeenCalledOnce()
    expect(store.restEndsAt).toBeNull()
    expect(ran('workout_rest').at(-1)).toEqual({ id: 9, endsAt: null })
  })

  it('leaves the notification alone in the background and clears it on return', async () => {
    const store = await session()
    store.startRest(60)
    visibility = 'hidden'
    await vi.advanceTimersByTimeAsync(61_000)
    expect(ran('|cancel')).toEqual([])
    expect(navigator.vibrate).not.toHaveBeenCalled()
    visibility = 'visible'
    store.onReturn()
    await flush()
    expect(ran('|cancel')).toHaveLength(1)
  })

  it('changes and skips the rest', async () => {
    const store = await session()
    store.startRest(60)
    const end = Date.now() + 60_000
    store.adjustRest(15)
    expect(store.restEndsAt).toBe(end + 15_000)
    store.adjustRest(-15)
    await flush()
    expect(new Date(shown().at(-1)!.schedule.at.date).getTime()).toBe(end)
    await vi.advanceTimersByTimeAsync(50_000)
    store.adjustRest(-15)
    expect(store.restEndsAt).toBeNull()
    await flush()
    expect(ran('|cancel')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })

  it('goes on after a restart, or ends quietly when it is over', async () => {
    const end = Date.now() + 30_000
    const store = await session({ restEndsAtMs: end })
    expect(store.restEndsAt).toBe(end)
    expect(shown()).toHaveLength(1)
    store.editor.set(null)
    stored = workout({ restEndsAtMs: Date.now() - 1000 })
    store.skipRest()
    await store.load()
    await flush()
    expect(store.restEndsAt).toBeNull()
    expect(ran('workout_rest').at(-1)).toEqual({ id: 9, endsAt: null })
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })

  it('keeps one channel for the chosen sound and vibration', async () => {
    const store = await session()
    store.startRest(60)
    await flush()
    useSettingsStore().settings.restSound = false
    await flush()
    expect(shown().map((s) => s.channelId)).toEqual(['rest-sound-vibrate', 'rest-vibrate'])
    expect(ran('|create_channel').at(-1)).toMatchObject({ id: 'rest-vibrate', sound: 'rest_silent', vibration: true })
    expect(ran('|delete_channel').slice(-3).map((a) => a.id)).toEqual(['rest-sound-vibrate', 'rest-sound', 'rest'])
    useSettingsStore().settings.restNotify = false
    await flush()
    expect(ran('|cancel')).toHaveLength(1)
  })
})

describe('a saved workout', () => {
  const finished = () => workout({ status: 'completed', elapsedMs: 60_000, resumedAtMs: null, exercises: [exercise(1, 'Bench', 'weight_reps', { sets: [{ ...emptySet(), weightKg: 60, reps: 8, done: true }] })] })

  it('is shared as text', async () => {
    stored = finished()
    const { button } = await open('/history/9')
    await button('Share').trigger('click')
    await flushPromises()
    expect((ran('share_text')[0] as { text: string }).text).toContain('1. 60 kg × 8')
  })

  it('is edited and saved', async () => {
    stored = finished()
    const { w, button, field } = await open('/history/9')
    await button('Edit').trigger('click')
    await flushPromises()
    await field('Bench, set 1, reps').setValue('10')
    await button('Done editing').trigger('click')
    await flushPromises()
    expect(lastSave().exercises[0]!.sets[0]).toMatchObject({ reps: 10, done: true })
    expect(w.text()).toContain('60 kg × 10')
    expect(ran('workout_records')).toHaveLength(2)
  })

  it('is copied to today and deleted after asking', async () => {
    stored = finished()
    const { router, button } = await open('/history/9')
    await button('Do again').trigger('click')
    await flushPromises()
    const plan = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Plan copy')!
    plan.click()
    await flushPromises()
    expect(ran('workout_copy')).toEqual([{ id: 9, date: localDay(), today: localDay() }])
    await button('Delete').trigger('click')
    settleConfirm(true)
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/history'))
    expect(ran('workout_delete')).toEqual([{ id: 9 }])
  })

  it('starts when it was planned', async () => {
    stored = { ...finished(), status: 'planned' }
    const { router, button } = await open('/history/9')
    await button('Start now').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(ran('workout_start_planned')).toEqual([{ id: 9, today: localDay() }])
  })

  it('sends the workout in progress to Today', async () => {
    stored = workout()
    const { router } = await open('/history/9')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
  })
})
