import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { CARD_KINDS, moved, newCard, sanitizeCards } from '@/lib/dashboard'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { NO_STEPS } from './ipcDefaults'
import { chooseOption } from './selectHelpers'

vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => 'android', log: async () => {} }))
vi.mock('@/components/charts/EChart.vue', () => ({ default: { props: ['label'], template: '<div role="img" :aria-label="label" />' } }))
beforeAll(async () => {
  await Promise.all([import('@/pages/dashboard/DashboardPage.vue'), import('@/pages/steps/StepsPage.vue'), import('@/pages/body/BodyPage.vue'), import('@/pages/settings/SettingsPage.vue')])
}, 60_000)

const TODAY = '2027-01-13'
type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}
const ran = (name: string) => calls.filter(([cmd]) => cmd === name).map(([, args]) => args)
const goals = (targets = {}) => ({ exercises: [], targets: { workoutsPerWeek: 4, calories: null, protein: null, carbohydrates: null, fat: null, fibre: null, stepsPerDay: 8000, ...targets } })
const profile = { heightCm: 180, sex: 'male', bornOn: '1997-01-13', activity: 'moderate', aim: 'maintain' }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  const day = (date: string, steps: number, more = {}) => ({ date, steps, estimated: false, corrected: false, ...more })
  replies = {
    ...NO_STEPS,
    steps_sync: { ...NO_STEPS.steps_sync, on: true },
    steps_days: [day('2027-01-11', 9000), day('2027-01-12', 8000, { estimated: true }), day(TODAY, 4321)],
    steps_hours: Array.from({ length: 24 }, (_, h) => (h === 8 ? 4000 : h === 9 ? 321 : 0)),
    steps_turn: true,
    profile_get: profile,
    goal_list: goals(),
    exercise_library: { categories: [], exercises: [{ id: 7, name: 'Bench press', categoryId: null, exerciseType: 'weight_reps', primaryMuscle: '', secondaryMuscles: '', equipment: '', instructions: '', favourite: false, builtIn: true }] },
    measurement_types: [{ id: 1, key: 'weight', name: 'Weight', unit: 'kg', visible: true, entries: 1, latest: { date: TODAY, value: 80 }, previous: null, goal: null }],
    measurement_list: [{ id: 1, date: TODAY, value: 80, notes: '' }],
    statistics_range: {
      training: [{ date: TODAY, workouts: 1, elapsedMs: 2_700_000, sets: 6, reps: 30, volumeKg: 3000, distanceM: 0 }],
      categories: [{ name: 'Chest', colour: '#ef4444', sets: 6 }],
      food: [{ date: TODAY, calories: 2000, protein: 100, carbohydrates: 200, fat: 60, fibre: 0 }],
      weights: [],
    },
    record_list: { exercises: [], newest: [{ exerciseId: 7, value: 100, date: TODAY, workoutId: 3 }] },
    progress_sets: [{ workoutId: 3, date: TODAY, weightKg: 100, reps: 5, distanceM: null, durationSeconds: null }],
    dashboard_list: [{ id: 1, name: 'Mine', cards: [{ id: 1, kind: 'steps', period: '7', size: 'wide' }, { id: 2, kind: 'goals' }] }, { id: 2, name: 'Empty', cards: [] }],
    dashboard_save: 1,
  }
  mockIPC(async (cmd, args) => {
    // As the IPC does it: the stores hand over reactive objects.
    calls.push([cmd, JSON.parse(JSON.stringify(args ?? {})) as Args])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    return reply
  })
})
enableAutoUnmount(afterEach)
afterEach(async () => {
  await flushPromises()
  vi.useRealTimers()
  clearMocks()
})

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.find('[aria-label=Loading]').exists() || w.html().length < 20).toBe(false))
  await flushPromises()
  const page = new DOMWrapper(document.body)
  const button = (text: string) => page.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()).startsWith(text))!
  return { w, router, page, button }
}

describe('cards', () => {
  it('can show fibre', () => {
    expect(sanitizeCards([{ id: 1, kind: 'food', measure: 'fibre' }])[0]!.measure).toBe('fibre')
  })

  it('are read field by field', () => {
    expect(sanitizeCards('x')).toEqual([])
    expect(
      sanitizeCards([null, { kind: 'moon' }, { kind: 'exercise' }, { id: 5, kind: 'food', period: '8', size: 'huge', measure: 'fat' }, { id: 5, kind: 'training', measure: 'fat' }, { kind: 'exercise', exerciseId: 7, measure: 'weight', period: '365' }]),
    ).toEqual([
      { id: 5, kind: 'food', period: '30', size: 'half', measure: 'fat' },
      { id: 6, kind: 'training', period: '30', size: 'half', measure: 'workouts' },
      { id: 7, kind: 'exercise', period: '365', size: 'half', measure: 'weight', exerciseId: 7 },
    ])
  })

  it('move up and down', () => {
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
  })
})

describe('Dashboard', () => {
  it('shows every kind of card', async () => {
    const cards = CARD_KINDS.map((k, i) => ({ ...newCard(k.kind, []), id: i + 1, ...(k.kind === 'exercise' ? { exerciseId: 7 } : {}) }))
    replies.dashboard_list = [{ id: 1, name: 'All', cards }]
    const { w } = await open('/dashboard')
    const text = (label: string) => w.find(`article[aria-label="${label}"]`).text()
    const chart = (label: string) => w.find(`article[aria-label="${label}"] [role=img]`).attributes('aria-label')
    expect(w.findAll('article')).toHaveLength(CARD_KINDS.length)
    expect(chart('Steps')).toBe('Steps by day, last 30 days. The most: 9,000 steps.')
    expect(chart('Steps today by hour')).toContain('4,321 steps in all')
    expect(chart('Workouts')).toContain('1 workout')
    expect(text('Sets by category')).toContain('Chest')
    expect(chart('Bench press')).toContain('116.67 kg')
    expect(text('Training totals')).toContain('45 min')
    expect(chart('Weight')).toContain('80 kg')
    expect(chart('BMI')).toBe('BMI: 24.7 on Jan 13, 2027')
    expect(text('Daily calories')).toContain('2,760 kcal')
    expect(chart('Calories')).toContain('2,000 kcal')
    expect(text('Goals')).toContain('4,321 / 8,000')
    expect(text('Newest records')).toContain('Bench press')
  })

  it('goes on when one card fails', async () => {
    replies.dashboard_list = [{ id: 1, name: 'Mine', cards: [{ kind: 'records' }, { kind: 'steps' }] }]
    replies.record_list = new Error('disk full')
    const { w } = await open('/dashboard')
    expect(w.find('article[aria-label="Newest records"] [role=alert]').text()).toContain('disk full')
    expect(w.find('article[aria-label=Steps] [role=img]').exists()).toBe(true)
  })

  it('adds a card from the gallery', async () => {
    const { button, page } = await open('/dashboard')
    await button('Add a card').trigger('click')
    await flushPromises()
    expect(page.findAll('[role=dialog] li')).toHaveLength(CARD_KINDS.length)
    await button('Food').trigger('click')
    await chooseOption('#card-measure', 'Protein')
    await page.find('form').trigger('submit')
    await flushPromises()
    const saved = ran('dashboard_save')[0]!
    expect(saved).toMatchObject({ id: 1, name: 'Mine' })
    expect((saved.cards as object[]).at(-1)).toEqual({ id: 3, kind: 'food', period: '30', size: 'half', measure: 'protein' })
  })

  it('moves and removes cards while editing', async () => {
    const { button } = await open('/dashboard')
    expect(button('Remove card')).toBeUndefined()
    await button('Edit').trigger('click')
    await button('Move card down').trigger('click')
    await flushPromises()
    await button('Remove card').trigger('click')
    await flushPromises()
    const ids = ran('dashboard_save').map((c) => (c.cards as { id: number }[]).map((x) => x.id))
    expect(ids).toEqual([[2, 1], [2]])
  })

  it('keeps the chosen dashboard in the address', async () => {
    const { w, router } = await open('/dashboard')
    await chooseOption('[aria-label=Dashboard]', 'Empty')
    expect(router.currentRoute.value.query).toEqual({ id: '2' })
    expect(w.text()).toContain('No cards yet')
  })
})

describe('Steps', () => {
  it('shows today, the goal, the streak and the history', async () => {
    const { w } = await open('/steps')
    expect(w.find('[data-testid=today-steps]').text()).toBe('4,321')
    expect(w.text()).toContain('of 8,000 steps')
    expect(w.text()).toContain('Goal reached 2 days in a row')
    expect(w.text()).toContain('About 3.23 km · 129 kcal')
    expect(w.find('[role=img]').attributes('aria-label')).toContain('The most: 9,000 steps')
    expect(w.text()).toContain('Estimated because counting was interrupted: Tue, Jan 12')
  })

  it('shows the hours of a day', async () => {
    const { w, page } = await open('/steps')
    await page.findAll('[role=radio]').find((r) => r.text() === 'Day')!.trigger('click')
    await flushPromises()
    expect(ran('steps_hours')).toEqual([{ day: TODAY }])
    expect(w.findAll('details tbody tr')).toHaveLength(2)
  })

  it('opens on the day of a link', async () => {
    const { w } = await open('/steps?day=2027-01-11')
    expect(ran('steps_hours')[0]).toEqual({ day: '2027-01-11' })
    expect(w.text()).toContain('Monday, January 11, 2027')
  })

  it.each(['2027-01-14', '2027-02-30', 'x'])('opens on this week for the day %s', async (day) => {
    const { w } = await open(`/steps?day=${day}`)
    expect(ran('steps_hours')).toEqual([])
    expect(w.findAll('[role=radio]').find((r) => r.attributes('aria-checked') === 'true')!.text()).toBe('Week')
  })

  it('pauses for a while', async () => {
    const { button, page } = await open('/steps')
    await button('Pause').trigger('click')
    await flushPromises()
    const item = page.findAll('[role=menuitem]').find((i) => i.text() === 'For 1 hour')!
    await item.trigger('click')
    await flushPromises()
    expect(ran('steps_pause')).toEqual([{ paused: true, untilMs: Date.now() + 3_600_000 }])
  })

  it('explains a refused permission and leaves counting off', async () => {
    replies.steps_sync = { ...NO_STEPS.steps_sync, allowed: false }
    replies.steps_turn = false
    const { w } = await open('/steps')
    expect(w.find('[role=alert]').exists()).toBe(false)
    await w.find('#count-steps').trigger('click')
    await flushPromises()
    expect(ran('steps_turn')).toEqual([{ on: true }])
    expect(w.find('[role=alert]').text()).toContain('Physical activity')
  })

  it('lets a phone without the sensor enter steps by hand', async () => {
    replies.steps_sync = { ...NO_STEPS.steps_sync, available: false }
    const { w, button, page } = await open('/steps')
    expect(w.find('#count-steps').exists()).toBe(false)
    await button('Correct a day').trigger('click')
    await flushPromises()
    await page.find('input[aria-label=Steps]').setValue('5000')
    await page.find('form').trigger('submit')
    await flushPromises()
    expect(ran('steps_correct')).toEqual([{ day: TODAY, steps: 5000, today: TODAY }])
  })

  it('says when counting was interrupted', async () => {
    replies.steps_sync = { ...NO_STEPS.steps_sync, on: true, interruptedMs: Date.now(), batteryUnrestricted: false }
    const { w, button } = await open('/steps')
    expect(w.text()).toContain('Counting was interrupted')
    await button('Battery settings').trigger('click')
    await button('Close').trigger('click')
    await flushPromises()
    expect(ran('steps_open_settings')).toEqual([{ page: 'battery' }])
    expect(ran('steps_dismiss')).toHaveLength(1)
  })
})

describe('BMI and daily calories', () => {
  it('are shown on Body, and become a goal only on request', async () => {
    const { w, button } = await open('/body')
    expect(w.text()).toContain('24.7')
    expect(w.text()).toContain('Healthy weight for your height: 60 to 81 kg')
    expect(ran('targets_set')).toEqual([])
    await button('Use as my calorie goal').trigger('click')
    await flushPromises()
    expect(ran('targets_set')).toEqual([{ targets: { ...goals().targets, calories: 2760 } }])
  })

  it('ask for what is missing, and are hidden for minors', async () => {
    replies.profile_get = { ...profile, heightCm: null }
    expect((await open('/body')).w.text()).toContain('Add your height to see them')
    setActivePinia(createPinia())
    replies.profile_get = { ...profile, bornOn: '2012-01-01' }
    const { w } = await open('/body')
    expect(w.text()).toContain('not shown for people under 18')
    expect(w.text()).not.toContain('24.7')
  })

  it('are filled in under Settings', async () => {
    const { w } = await open('/settings/profile')
    await w.find('input[aria-label="Height (cm)"]').setValue('175,5')
    await flushPromises()
    expect(ran('profile_set').at(-1)).toEqual({ profile: { ...profile, heightCm: 175.5 } })
    await chooseOption('[id$=-activity]', 'Very active: hard exercise 6–7 days a week')
    expect(ran('profile_set').at(-1)).toMatchObject({ profile: { activity: 'active' } })
  })
})
