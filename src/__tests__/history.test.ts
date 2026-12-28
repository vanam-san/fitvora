import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { settleConfirm } from '@/composables/useConfirm'
import { daysBetween, groupByMonth, monthGrid, openPlanDays, parseDay } from '@/lib/history'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import type { HistoryPage, PlanDate, WorkoutSummary } from '@/types/training'
import { NO_STEPS } from './ipcDefaults'
import { chooseOption } from './selectHelpers'

vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => 'android', log: async () => {} }))

const TODAY = '2027-01-13'
const goals = (stepsPerDay: number | null) => ({ exercises: [], targets: { workoutsPerWeek: null, calories: null, protein: null, carbohydrates: null, fat: null, fibre: null, stepsPerDay } })
const summary = (id: number, date: string, change: Partial<WorkoutSummary> = {}): WorkoutSummary => ({
  id, name: `Workout ${id}`, routineId: null, date, status: 'completed', elapsedMs: 60_000, exerciseCount: 1, setCount: 3, colour: '#ef4444', ...change,
})
const planDate = (date: string, routineId: number | null): PlanDate => ({
  date, routineId, routineName: routineId && `Routine ${routineId}`, colour: null, plannedName: null, change: null,
})

describe('history dates', () => {
  it('shows six weeks from the first day of the week', () => {
    // 1 February 2027 is a Monday, 1 August 2027 a Sunday.
    expect(monthGrid('2027-02', 1)).toEqual({ from: '2027-02-01', to: '2027-03-14' })
    expect(monthGrid('2027-02', 0)).toEqual({ from: '2027-01-31', to: '2027-03-13' })
    expect(monthGrid('2027-08', 0)).toEqual({ from: '2027-08-01', to: '2027-09-11' })
    expect(monthGrid('2027-08', 1)).toEqual({ from: '2027-07-26', to: '2027-09-05' })
    // The year end and a leap day.
    expect(monthGrid('2028-01', 1)).toEqual({ from: '2027-12-27', to: '2028-02-06' })
    expect(monthGrid('2028-02', 1)).toEqual({ from: '2028-01-31', to: '2028-03-12' })
  })

  it('always counts 42 days in that grid, also when the clock changes', () => {
    for (let m = 1; m <= 12; m++) {
      const { from, to } = monthGrid(`2027-${String(m).padStart(2, '0')}`, 1)
      expect(daysBetween(from, to)).toBe(42)
    }
    expect(daysBetween(TODAY, TODAY)).toBe(1)
  })

  it('accepts only real days', () => {
    expect(parseDay('2028-02-29')).toBe('2028-02-29')
    for (const bad of ['2027-02-29', '2027-13-01', '2027-1-1', 'x', '', null, undefined, ['2027-01-01']]) expect(parseDay(bad)).toBeNull()
  })

  it('leaves out plan days that are rest days, logged or planned', () => {
    const plan = [planDate('2027-01-13', 4), planDate('2027-01-14', null), planDate('2027-01-15', 5), planDate('2027-01-16', 4)]
    const workouts = [
      summary(1, '2027-01-13', { routineId: 4 }),
      summary(2, '2027-01-15', { routineId: 4 }),
      summary(3, '2027-01-16', { routineId: 4, status: 'planned' }),
    ]
    expect(openPlanDays(plan, workouts).map((d) => d.date)).toEqual(['2027-01-15'])
  })

  it('groups by month in the given order', () => {
    const groups = groupByMonth([summary(3, '2027-01-02'), summary(2, '2027-01-01'), summary(1, '2026-12-31')])
    expect(groups.map((g) => [g.month, g.workouts.map((w) => w.id)])).toEqual([['2027-01', [3, 2]], ['2026-12', [1]]])
  })
})

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([import('@/pages/history/HistoryPage.vue'), import('@/pages/history/WorkoutPage.vue')])
}, 60_000)

type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}
let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  replies = {
    ...NO_STEPS,
    goal_list: goals(8000),
    exercise_library: {
      categories: [{ id: 2, name: 'Chest', colour: '#ef4444' }],
      exercises: [{ id: 7, name: 'Bench', categoryId: 2, exerciseType: 'weight_reps', primaryMuscle: '', secondaryMuscles: '', equipment: '', instructions: '', favourite: false, builtIn: true }],
    },
    workout_history: [],
    workout_history_page: { open: [], finished: [], more: false } satisfies HistoryPage,
    plan_dates: [],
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
  settleConfirm(false)
  await flushPromises()
  vi.useRealTimers()
  window.history.replaceState(null, '')
  clearMocks()
  vi.restoreAllMocks()
})

const ran = (name: string) => calls.filter(([cmd]) => cmd === name).map(([, args]) => args)
const ALL = { exerciseId: null, categoryId: null }

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.find('[aria-label=Loading]').exists() || w.html().length < 20).toBe(false))
  await flushPromises()
  const button = (text: string) => w.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()) === text)!
  const cell = (date: string) => w.find(`[data-slot=calendar-cell-trigger][data-value="${date}"]`)
  const marks = (date: string) => cell(date).findAll('[data-mark]').map((m) => m.attributes('data-mark'))
  const links = () => w.findAll('a').map((a) => a.attributes('href'))
  return { w, router, button, cell, marks, links }
}

describe('month view', () => {
  it('marks workouts and open plan days, and lists the chosen day', async () => {
    replies.workout_history = [
      summary(1, '2027-01-04'),
      summary(2, '2027-01-04', { colour: null }),
      summary(3, '2027-01-20', { status: 'planned', routineId: 4 }),
    ]
    replies.plan_dates = [planDate(TODAY, 4), planDate('2027-01-20', 4), planDate('2027-01-21', 5)]
    const { w, router, cell, marks, links } = await open('/history')
    expect(ran('workout_history')).toEqual([{ from: '2026-12-28', to: '2027-02-07', filter: ALL }])
    // The plan is asked from today on: 13 January to 7 February.
    expect(ran('plan_dates')).toEqual([{ from: TODAY, count: 26 }])
    expect(marks('2027-01-04')).toEqual(['done', 'done'])
    expect(marks('2027-01-05')).toEqual([])
    expect(marks('2027-01-20')).toEqual(['planned'])
    expect(marks('2027-01-21')).toEqual(['planned'])
    expect(cell('2027-01-04').attributes('aria-label')).toBe('Monday, January 4, 2027, 2 workouts')
    // Today's routine is started from Today.
    expect(w.text()).toContain('Routine 4')
    expect(links()).toEqual(['/'])

    await cell('2027-01-04').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ day: '2027-01-04' })
    expect(links()).toEqual(['/history/1', '/history/2'])
    await cell('2027-01-20').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Planned')
    expect(links()).toEqual(['/history/3'])
    await cell('2027-01-21').trigger('click')
    await flushPromises()
    expect(links()).toEqual(['/plan'])
    await cell('2027-01-05').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('No workouts on this day')
    expect(ran('workout_history')).toHaveLength(1)
  })

  it('starts the week on the chosen day', async () => {
    useSettingsStore().settings.weekStartsOn = 0
    const { w } = await open('/history')
    expect(ran('workout_history')).toMatchObject([{ from: '2026-12-27', to: '2027-02-06' }])
    expect(w.find('[data-slot=calendar-head-cell]').text()).toBe('Sun')
    expect(w.findAll('[data-slot=calendar-cell-trigger]')).toHaveLength(42)
  })

  it('changes the month, and asks for no plan in the past', async () => {
    const { w, router, button } = await open('/history')
    await button('Previous month').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ day: '2026-12-01' })
    expect(ran('workout_history').at(-1)).toMatchObject({ from: '2026-11-30', to: '2027-01-10' })
    expect(ran('plan_dates')).toHaveLength(1)
    await chooseOption('[aria-label=Year]', '2028')
    expect(router.currentRoute.value.query).toEqual({ day: '2028-12-01' })
    await chooseOption('[aria-label=Month]', 'Feb')
    expect(router.currentRoute.value.query).toEqual({ day: '2028-02-01' })
    await button('Today').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
    expect(w.find('[data-selected][data-slot=calendar-cell-trigger]').attributes('data-value')).toBe(TODAY)
  })

  it('opens the month of a day from the neighbouring month', async () => {
    const { w, cell } = await open('/history')
    await cell('2027-02-03').trigger('click')
    await flushPromises()
    expect(ran('workout_history').at(-1)).toMatchObject({ from: '2027-02-01' })
    expect(w.text()).toContain('Wednesday, February 3, 2027')
  })

  it('ignores a slow answer for a month that was left', async () => {
    let release = (_: WorkoutSummary[]) => {}
    replies.workout_history = (args: Args) =>
      args.from === '2026-12-28' ? [] : args.from === '2027-02-01' ? new Promise((done) => (release = done)) : [summary(9, '2027-03-01')]
    const { button, links } = await open('/history')
    await button('Next month').trigger('click')
    await flushPromises()
    await button('Next month').trigger('click')
    await flushPromises()
    expect(links()).toEqual(['/history/9'])
    release([summary(8, '2027-03-01')])
    await flushPromises()
    expect(links()).toEqual(['/history/9'])
  })

  it('moves on when the day changed in the background', async () => {
    const { w } = await open('/history')
    vi.setSystemTime(new Date(2027, 0, 14, 0, 1))
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(ran('plan_dates').at(-1)).toMatchObject({ from: '2027-01-14' })
    expect(w.text()).toContain('Thursday, January 14, 2027')
  })

  it('shows why loading failed and tries again', async () => {
    replies.workout_history = new Error('disk full')
    const { w, button } = await open('/history?day=nonsense')
    expect(w.find('[role=alert]').text()).toContain('disk full')
    replies.workout_history = []
    await button('Try again').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Wednesday, January 13, 2027')
  })
})

describe('steps in the month view', () => {
  const day = (date: string, steps: number) => ({ date, steps, estimated: false, corrected: false })
  beforeEach(() => {
    replies.steps_days = [day('2027-01-04', 8412), day('2027-01-05', 950), day('2027-01-06', 0), day('2027-01-07', 8000)]
  })

  it('shows them on their days and says when the goal was reached', async () => {
    replies.workout_history = [summary(1, '2027-01-04')]
    const { w, cell, links } = await open('/history')
    const steps = (date: string) => cell(date).find('[data-steps]')
    expect(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-08'].map((d) => steps(d).attributes('data-steps'))).toEqual(['8.4K', '950', '', ''])
    // The label must contain the text of the button, for people who use their voice.
    expect(cell('2027-01-04').text()).toBe('4')
    expect(['2027-01-04', '2027-01-05', '2027-01-07'].map((d) => steps(d).classes('font-bold'))).toEqual([true, false, true])
    expect(cell('2027-01-04').attributes('aria-label')).toBe('Monday, January 4, 2027, 1 workout, 8,412 steps, step goal reached')
    expect(cell('2027-01-05').attributes('aria-label')).toBe('Tuesday, January 5, 2027, 950 steps')
    expect(links()).toEqual([])

    await cell('2027-01-04').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('8,412 steps')
    expect(w.text()).toContain('Goal reached')
    expect(links()).toEqual(['/history/1', '/steps?day=2027-01-04'])
    await cell('2027-01-05').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('950 steps')
    expect(w.text()).not.toContain('Goal reached')
  })

  it('marks no day without a goal', async () => {
    replies.goal_list = goals(null)
    const { w, cell } = await open('/history?day=2027-01-04')
    expect(cell('2027-01-04').find('[data-steps]').classes('font-bold')).toBe(false)
    expect(w.text()).not.toContain('Goal reached')
  })

  it('leaves them out of filtered workouts', async () => {
    const { cell, links } = await open('/history?category=2&day=2027-01-04')
    expect(cell('2027-01-04').find('[data-steps]').attributes('data-steps')).toBe('')
    expect(links()).toEqual([])
  })

  it('still shows the workouts when the steps cannot be read', async () => {
    replies.steps_sync = new Error('no answer')
    replies.workout_history = [summary(1, TODAY)]
    const { w, links } = await open('/history')
    expect(w.find('[role=alert]').exists()).toBe(false)
    expect(links()).toEqual(['/history/1'])
  })
})

describe('list view', () => {
  it('lists planned workouts, then finished ones by month, and loads more', async () => {
    replies.workout_history_page = ({ before }: Args): HistoryPage =>
      before === null
        ? { open: [summary(5, TODAY, { status: 'active' }), summary(6, '2027-01-20', { status: 'planned' })], finished: [summary(4, '2027-01-04')], more: true }
        : { open: [], finished: [summary(3, '2027-01-02'), summary(2, '2026-12-30')], more: false }
    const { w, router, button, links } = await open('/history')
    const list = w.findAll('[role=radio]').find((r) => r.text() === 'List')!
    await list.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'list' })
    expect(links()).toEqual(['/', '/history/6', '/history/4'])
    expect(w.text()).toContain('In progress')
    await button('Show earlier workouts').trigger('click')
    await flushPromises()
    expect(ran('workout_history_page').map((a) => a.before)).toEqual([null, 4])
    expect(links()).toEqual(['/', '/history/6', '/history/4', '/history/3', '/history/2'])
    expect(w.findAll('h2').map((h) => h.text())).toEqual(['Planned', 'January 2027', 'December 2026'])
    expect(button('Show earlier workouts')).toBeUndefined()
  })

  it('says when there is nothing', async () => {
    expect((await open('/history?view=list')).w.text()).toContain('No workouts yet')
    expect((await open('/history?view=list&category=2')).w.text()).toContain('No matching workouts')
  })
})

describe('filter', () => {
  it('filters by exercise or category in both views and can be cleared', async () => {
    const { router, button } = await open('/history')
    const choose = async (name: string) => {
      const option = [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] li button')].find((b) => b.textContent?.trim() === name)!
      option.click()
      await flushPromises()
    }
    await button('All workouts').trigger('click')
    await flushPromises()
    await choose('Bench')
    expect(router.currentRoute.value.query).toEqual({ exercise: '7' })
    expect(ran('workout_history').at(-1)!.filter).toEqual({ exerciseId: 7, categoryId: null })
    // The weekly plan is not part of filtered results.
    expect(ran('plan_dates')).toHaveLength(1)
    await button('Bench').trigger('click')
    await flushPromises()
    await choose('Chest')
    expect(router.currentRoute.value.query).toEqual({ category: '2' })
    await router.replace('/history?view=list&category=2')
    await flushPromises()
    expect(ran('workout_history_page').at(-1)!.filter).toEqual({ exerciseId: null, categoryId: 2 })
    await button('Clear filter').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'list' })
    expect(ran('workout_history_page').at(-1)!.filter).toEqual(ALL)
  })

  it('names a filter whose exercise was deleted', async () => {
    const { button } = await open('/history?exercise=99')
    expect(button('Deleted exercise')).toBeDefined()
  })
})

describe('a workout opened from history', () => {
  it.each([
    ['/history?view=list&category=2', 'History', '/history?view=list&category=2'],
    ['/', 'Today', '/'],
    ['/plan', 'History', '/history'],
    [null, 'History', '/history'],
  ])('opened from %s links back to %s', async (back, text, href) => {
    window.history.replaceState({ back }, '')
    replies.workout_get = {
      id: 9, name: 'Push', routineId: null, date: TODAY, status: 'completed', notes: '', startedAtMs: 1, completedAtMs: 2,
      elapsedMs: 1, resumedAtMs: null, restEndsAtMs: null, exercises: [],
    }
    replies.workout_records = []
    const { w } = await open('/history/9')
    expect(w.find('a').text()).toBe(text)
    expect(w.find('a').attributes('href')).toBe(href)
  })
})
