import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import type { MeasurementType } from '@/types/body'
import type { Best, Goals, Records, Statistics, WorkoutStatistics } from '@/types/insights'
import { NO_STEPS } from './ipcDefaults'

vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => 'android', log: async () => {} }))
// The test page has no canvas to draw on.
vi.mock('@/components/charts/EChart.vue', () => ({ default: { props: ['label'], template: '<div role="img" :aria-label="label" />' } }))

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([
    import('@/pages/today/TodayPage.vue'), import('@/pages/progress/ProgressPage.vue'), import('@/pages/progress/ExerciseProgressPage.vue'),
    import('@/pages/goals/GoalsPage.vue'), import('@/pages/records/RecordsPage.vue'), import('@/pages/statistics/StatisticsPage.vue'),
  ])
}, 60_000)

const TODAY = '2027-01-13'
type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}

const exercise = (id: number, name: string, exerciseType = 'weight_reps') => ({
  id, name, categoryId: 2, exerciseType, primaryMuscle: '', secondaryMuscles: '', equipment: '', instructions: '', favourite: false, builtIn: true,
})
const best = (value: number, date = '2027-01-10', workoutId = 21): Best => ({ value, date, workoutId })
const none = { weight: null, reps: null, volume: null, distance: null, time: null, speed: null, repBests: [] }
const records: Records = {
  exercises: [
    { ...none, exerciseId: 7, workouts: 2, lastDate: '2027-01-10', weight: best(100), reps: best(5), volume: best(500), repBests: [{ reps: 5, ...best(100) }] },
    { ...none, exerciseId: 8, workouts: 1, lastDate: '2027-01-12', distance: best(5000), time: best(1500), speed: best(4) },
    { ...none, exerciseId: 9, workouts: 1, lastDate: '2027-01-01', reps: best(12) },
  ],
  newest: [{ exerciseId: 7, ...best(100) }],
}
const goals: Goals = { exercises: [{ exerciseId: 7, metric: 'weight', target: 120 }], targets: { workoutsPerWeek: 4, calories: 2500, protein: null, carbohydrates: null, fat: null, fibre: null, stepsPerDay: null } }
const totals = { workouts: 1, elapsedMs: 45 * 60_000, sets: 6, reps: 30, volumeKg: 3000, distanceM: 0 }
const statistics: Statistics = {
  training: [{ date: '2027-01-11', ...totals }, { date: '2027-01-12', ...totals }],
  categories: [{ name: 'Chest', colour: '#ef4444', sets: 9 }, { name: null, colour: null, sets: 3 }],
  food: [{ date: '2027-01-12', calories: 2000, protein: 100, carbohydrates: 200, fat: 60, fibre: 0 }, { date: TODAY, calories: 1000, protein: 50, carbohydrates: 100, fat: 30, fibre: 0 }],
  weights: [{ date: '2027-01-11', value: 80 }, { date: TODAY, value: 79.5 }],
}
const weight: MeasurementType = {
  id: 1, key: 'weight', name: 'Weight', unit: 'kg', visible: true, entries: 2,
  latest: { date: TODAY, value: 79.5 }, previous: null, goal: { direction: 'decrease', target: 75 },
}
const empty: Statistics = { training: [], categories: [], food: [], weights: [] }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  replies = {
    ...NO_STEPS,
    exercise_library: { categories: [{ id: 2, name: 'Chest', colour: '#ef4444' }], exercises: [exercise(7, 'Bench press'), exercise(8, 'Running', 'distance_time'), exercise(9, 'Dips')] },
    record_list: records,
    goal_list: goals,
    measurement_types: [weight],
    statistics_range: statistics,
    progress_sets: [
      { workoutId: 20, date: '2027-01-05', weightKg: 95, reps: 5, distanceM: null, durationSeconds: null },
      { workoutId: 21, date: '2027-01-10', weightKg: 100, reps: 5, distanceM: null, durationSeconds: null },
    ],
    workout_current: null, workout_overview: [], routine_list: [], plan_get: { startsOn: null, days: [] }, plan_dates: [],
  }
  mockIPC(async (cmd, args) => {
    calls.push([cmd, structuredClone(args as Args)])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    return typeof reply === 'function' ? await reply(args) : reply
  })
})
enableAutoUnmount(afterEach)
afterEach(async () => {
  await flushPromises()
  vi.useRealTimers()
  clearMocks()
})

const ran = (name: string) => calls.filter(([cmd]) => cmd === name).map(([, args]) => args)

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.find('[aria-label=Loading]').exists() || w.html().length < 20).toBe(false))
  await flushPromises()
  // Dialogs are drawn outside the page.
  const page = new DOMWrapper(document.body)
  const button = (text: string) => page.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()).startsWith(text))!
  const links = () => w.findAll('a').map((a) => a.attributes('href'))
  const field = (label: string) => page.find(`input[aria-label="${label}"]`)
  return { w, router, page, button, links, field }
}

describe('Progress', () => {
  it('lists the exercises that were done, the last one first', async () => {
    const { w, links } = await open('/progress')
    expect(links()).toEqual(['/progress/8', '/progress/7', '/progress/9'])
    expect(w.text()).toContain('Jan 10, 2027 · 2 workouts')
    await w.find('input').setValue('bench')
    expect(links()).toEqual(['/progress/7'])
  })

  it('is empty before the first workout, and shows why loading failed', async () => {
    replies.record_list = { exercises: [], newest: [] }
    expect((await open('/progress')).w.text()).toContain('No progress yet')
    replies.record_list = new Error('disk full')
    expect((await open('/progress')).w.text()).toContain('disk full')
  })

  it('shows the graph, records, rep records and goal of an exercise', async () => {
    const { w, links } = await open('/progress/7')
    expect(w.find('[role=img]').attributes('aria-label')).toBe('Estimated 1RM from 110.83 kg on Jan 5, 2027 to 116.67 kg on Jan 10, 2027')
    expect(w.text()).toContain('100 kg / 120 kg')
    expect(w.find('[role=progressbar]').attributes('aria-label')).toBe('Heaviest weight: 83% of the goal')
    expect(links().filter((l) => l === '/history/21')).toHaveLength(4)
    expect(w.findAll('section[aria-labelledby=reps-heading] tbody tr')).toHaveLength(5)
  })

  it('keeps the graph in the address and uses the chosen formula and unit', async () => {
    const prefs = useSettingsStore()
    prefs.settings.weightUnit = 'lb'
    prefs.settings.oneRepMaxFormula = 'brzycki'
    const { w, router, button } = await open('/progress/7?metric=estimated_1rm&range=all')
    expect(w.find('[role=img]').attributes('aria-label')).toContain('to 248.02 lb')
    await button('Start at 0')?.trigger('click')
    await w.findAll('[role=switch]')[1]!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ metric: 'estimated_1rm', range: 'all', zero: '1' })
    // Two days make no trend.
    expect(w.findAll('[role=switch]')[0]!.attributes('disabled')).toBeDefined()
  })

  it('saves and removes a goal', async () => {
    const { button, field } = await open('/progress/7?metric=weight')
    await button('Set a goal').trigger('click')
    await flushPromises()
    expect((field('Heaviest weight (kg)').element as HTMLInputElement).value).toBe('120')
    await field('Heaviest weight (kg)').setValue('125,5')
    await button('Save').trigger('submit')
    await flushPromises()
    expect(ran('exercise_goal_set')).toEqual([{ exerciseId: 7, metric: 'weight', target: 125.5, today: TODAY }])
    await button('Edit goal:Heaviest weight').trigger('click')
    await flushPromises()
    await button('Remove goal').trigger('click')
    await flushPromises()
    expect(ran('exercise_goal_set').at(-1)).toMatchObject({ target: null })
  })

  it('says when an exercise is gone or was never done', async () => {
    expect((await open('/progress/99')).w.text()).toContain('This exercise no longer exists.')
    replies.progress_sets = []
    expect((await open('/progress/9')).w.text()).toContain('No finished workout has this exercise yet.')
  })
})

describe('Personal records', () => {
  it('shows the best results, also of sets without a weight', async () => {
    const { w, links } = await open('/records')
    expect(links()).toEqual(['/progress/7', '/progress/8', '/progress/9'])
    const rows = w.findAll('li').map((l) => l.text())
    expect(rows[0]).toContain('1RM about 116.67 kg')
    expect(rows[1]).toContain('5 km')
    expect(rows[2]).toContain('12 reps')
  })

  it('links the newest records to their workouts', async () => {
    const { w, links } = await open('/records?view=newest')
    expect(links()).toEqual(['/history/21'])
    expect(w.text()).toContain('Heaviest weight · Jan 10, 2027')
  })
})

describe('Goals', () => {
  it('shows every goal with how far it is', async () => {
    const { w, links } = await open('/goals')
    expect(ran('statistics_range')).toEqual([{ from: '2027-01-11', to: '2027-01-17' }])
    const text = w.text()
    for (const part of ['2 / 4', '1,000 / 2,500 kcal', 'Bench press: heaviest weight', '100 kg / 120 kg', 'Goal: 75 kg · 4.5 kg to go']) expect(text).toContain(part)
    expect(links()).toEqual(['/body/1'])
  })

  it('shows and saves a goal for fibre', async () => {
    replies.goal_list = { ...goals, targets: { ...goals.targets, fibre: 30 } }
    replies.statistics_range = { ...statistics, food: [{ date: TODAY, calories: 0, protein: 0, carbohydrates: 0, fat: 0, fibre: 12 }] }
    const { w, button, field } = await open('/goals')
    expect(w.text()).toContain('Fibre today')
    expect(w.text()).toContain('12 / 30 g')
    await button('Edit').trigger('click')
    await flushPromises()
    await field('Fibre (g)').setValue('35')
    await button('Save').trigger('submit')
    await flushPromises()
    expect(ran('targets_set')).toMatchObject([{ targets: { calories: 2500, fibre: 35 } }])
  })

  it('saves weekly and daily goals; an empty field is no goal', async () => {
    const { button, field } = await open('/goals')
    await button('Edit').trigger('click')
    await flushPromises()
    await field('Calories (kcal)').setValue('')
    await field('Protein (g)').setValue('150')
    await field('Fat (g)').setValue('0')
    await button('Save').trigger('submit')
    await flushPromises()
    expect(ran('targets_set')).toEqual([{ targets: { workoutsPerWeek: 4, calories: null, protein: 150, carbohydrates: null, fat: null, fibre: null, stepsPerDay: null } }])
  })

  it('adds a goal for a chosen exercise', async () => {
    const { button, field } = await open('/goals')
    await button('Add goal').trigger('click')
    await flushPromises()
    await button('Running').trigger('click')
    await flushPromises()
    await field('Longest distance (km)').setValue('10')
    await button('Save').trigger('submit')
    await flushPromises()
    expect(ran('exercise_goal_set')).toEqual([{ exerciseId: 8, metric: 'distance', target: 10_000, today: TODAY }])
  })
})

describe('Statistics', () => {
  it('adds up a week and steps through weeks', async () => {
    const { w, router, button } = await open('/statistics')
    const text = w.text()
    for (const part of ['Jan 11, 2027 – Jan 17, 2027', '1 h 30 min', '6,000 kg', 'Uncategorised', 'Average of the 2 days with food', '1,500 kcal', '-0.5 kg since Mon, Jan 11']) expect(text).toContain(part)
    expect(w.findAll('[role=img]').map((c) => c.attributes('aria-label')!.split(',')[0])).toEqual(['Workouts', 'Calories on a logged day', 'Body weight from 80 kg to 79.5 kg'])
    expect(button('Next week').attributes('disabled')).toBeDefined()
    await button('Previous week').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ day: '2027-01-04' })
    expect(ran('statistics_range').at(-1)).toEqual({ from: '2027-01-04', to: '2027-01-10' })
    expect(button('Next week').attributes('disabled')).toBeUndefined()
  })

  it('shows the steps of the period, also when nothing else can be loaded with them', async () => {
    const day = (date: string, steps: number) => ({ date, steps, estimated: false, corrected: false })
    replies.steps_days = [day('2027-01-05', 20_000), day('2027-01-11', 9000), day('2027-01-12', 4000)]
    const { w, button } = await open('/statistics')
    const steps = () => w.find('[aria-labelledby=steps-heading]')
    for (const part of ['13,000', '6,500', 'Jan 11, 2027', '9.17 km']) expect(steps().text()).toContain(part)
    expect(steps().find('[role=img]').attributes('aria-label')).toContain('Steps by day, Jan 11, 2027 – Jan 17, 2027. The most: 9,000 steps')
    await button('Previous week').trigger('click')
    await flushPromises()
    expect(steps().text()).toContain('20,000')
    replies.steps_sync = new Error('no answer')
    const failed = (await open('/statistics')).w
    expect(failed.find('[aria-labelledby=steps-heading] [role=alert]').exists()).toBe(true)
    expect(failed.text()).toContain('6,000 kg')
  })

  it('reads months, years and own dates, also given the wrong way round', async () => {
    await open('/statistics?by=month&day=2026-02-10')
    await open('/statistics?by=year')
    await open('/statistics?by=custom&from=2027-01-10&to=2027-01-02')
    expect(ran('statistics_range')).toEqual([{ from: '2026-02-01', to: '2026-02-28' }, { from: '2027-01-01', to: '2027-12-31' }, { from: '2027-01-02', to: '2027-01-10' }])
  })

  it('steps through single workouts', async () => {
    const one: WorkoutStatistics = { id: 21, name: 'Push', date: '2027-01-10', totals, categories: statistics.categories, previous: 20, next: null }
    replies.statistics_workout = ({ id }: { id: number | null }) => (id === 20 ? { ...one, id: 20, name: 'Pull', previous: null, next: 21 } : one)
    const { w, button, links } = await open('/statistics?by=workout')
    expect(w.text()).toContain('Push')
    expect(links()).toEqual(['/history/21'])
    expect(w.find('[role=img]').exists()).toBe(false)
    await button('Previous workout').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Pull')
    expect(button('Previous workout').attributes('disabled')).toBeDefined()
  })

  it('says when there is nothing', async () => {
    replies.statistics_range = empty
    const { w } = await open('/statistics')
    for (const part of ['No finished workouts in this period', 'No food logged', 'No steps in this period', 'No weight logged']) expect(w.text()).toContain(part)
    replies.statistics_workout = null
    expect((await open('/statistics?by=workout')).w.text()).toContain('No finished workouts yet')
  })

  it('ignores a slow answer for a week that was left', async () => {
    let answer: (s: Statistics) => void = () => {}
    const { w, button } = await open('/statistics')
    replies.statistics_range = () => new Promise<Statistics>((resolve) => (answer = resolve))
    await button('Previous week').trigger('click')
    await flushPromises()
    const slow = answer
    // Until the answer is here, the title and the numbers are still of the week shown.
    expect(w.text()).toContain('Jan 11, 2027 – Jan 17, 2027')
    replies.statistics_range = empty
    await button('Month').trigger('click')
    await flushPromises()
    slow(statistics)
    await flushPromises()
    expect(w.text()).toContain('January 2027')
    expect(w.text()).toContain('No finished workouts in this period')
  })
})

describe('overview on Today', () => {
  it('shows the week, food and weight with their goals', async () => {
    const { w, links } = await open('/')
    for (const part of ['2 / 4', '1,000 / 2,500 kcal', '79.5 kg', '4.5 kg to go']) expect(w.text()).toContain(part)
    expect(links()).toEqual(expect.arrayContaining(['/statistics', '/body', '/nutrition']))
  })

  it('does not stop a workout from starting when it fails', async () => {
    replies.statistics_range = new Error('disk full')
    const { w, button } = await open('/')
    expect(w.text()).toContain('The overview could not be loaded: disk full')
    expect(button('Start an empty workout').attributes('disabled')).toBeUndefined()
    replies.statistics_range = statistics
    await button('Try again').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('2 / 4')
  })
})
