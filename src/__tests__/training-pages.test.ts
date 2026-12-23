import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { breadcrumbsFor } from '@/composables/useBreadcrumbs'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import { localDay } from '@/lib/dates'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'

type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}

const base = { primaryMuscle: '', secondaryMuscles: '', equipment: '', instructions: '', favourite: false }
const library = {
  categories: [{ id: 1, name: 'Chest', colour: '#ef4444' }],
  exercises: [
    { ...base, id: 1, name: 'Bench', categoryId: 1, exerciseType: 'weight_reps', builtIn: true },
    { ...base, id: 2, name: 'Ring Dip', categoryId: 1, exerciseType: 'reps', builtIn: false },
    { ...base, id: 3, name: 'Plank', categoryId: null, exerciseType: 'time', builtIn: true },
  ],
}

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([import('@/pages/exercises/ExercisesPage.vue'), import('@/pages/exercises/ExercisePage.vue'), import('@/pages/routines/RoutinesPage.vue'), import('@/pages/routines/RoutinePage.vue'), import('@/pages/plan/WeeklyPlanPage.vue')])
}, 60_000)

beforeEach(() => {
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  replies = {
    exercise_library: library,
    exercise_usage: ['Push'],
    routine_list: [{ id: 4, name: 'Push', exerciseCount: 2, setCount: 6, colour: '#ef4444' }],
    routine_usage: { weekdays: [1], swapDates: [] },
    routine_get: {
      id: 4, name: 'Push', notes: '',
      exercises: [1, 3].map((exerciseId) => ({ exerciseId, supersetGroup: null, plannedSets: 3, plannedReps: exerciseId === 1 ? 8 : null, restSeconds: null, notes: '' })),
    },
    plan_get: { startsOn: null, days: [] },
    plan_dates: [],
  }
  mockIPC((cmd, args) => {
    calls.push([cmd, args as Args])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    return reply
  })
})
enableAutoUnmount(afterEach)
afterEach(() => {
  settleConfirm(false)
  clearMocks()
})

const ran = (name: string) => calls.filter(([cmd]) => cmd === name).map(([, args]) => args)

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  const button = (text: string) => w.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()) === text)!
  return { w, router, button }
}

describe('exercises', () => {
  it('lists by category, filters and changes a favourite', async () => {
    const { w, button } = await open('/exercises')
    expect(w.findAll('h2').map((h) => h.text())).toEqual(['Chest', 'Uncategorised'])
    await button('Favourite Bench').trigger('click')
    expect(ran('exercise_set_favourite')).toEqual([{ id: 1, favourite: true }])
    await w.find('input[type=search]').setValue('dip')
    expect(w.text()).toContain('Ring Dip')
    expect(w.text()).not.toContain('Plank')
  })

  it('creates an exercise and returns to the list', async () => {
    const { w, router } = await open('/exercises/new')
    await w.find('#name').setValue('Dragon flag')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(ran('exercise_create')).toMatchObject([{ input: { name: 'Dragon flag', categoryId: null, exerciseType: 'weight_reps' } }])
    // The list page is loaded on demand.
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/exercises'))
  })

  it('shows a built-in exercise without fields to edit or delete', async () => {
    const { w, button } = await open('/exercises/1')
    expect(w.find('#name').exists()).toBe(false)
    expect(button('Delete')).toBeUndefined()
  })

  it('names the routines before deleting', async () => {
    const { button } = await open('/exercises/2')
    await button('Delete').trigger('click')
    await flushPromises()
    expect(confirmState.description).toContain('Push')
    settleConfirm(false)
    await flushPromises()
    expect(ran('exercise_delete')).toEqual([])
  })

  it('shows a load error with a way to retry', async () => {
    replies.exercise_library = new Error('disk full')
    const { w, button } = await open('/exercises')
    expect(w.find('[role=alert]').text()).toContain('disk full')
    replies.exercise_library = library
    await button('Try again').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Bench')
  })
})

describe('routines', () => {
  it('links a superset and saves it', async () => {
    const { w, router, button } = await open('/routines/4')
    expect(w.findAll('input[role=spinbutton]')).toHaveLength(5)
    await button('Link as superset: Bench and Plank').trigger('click')
    expect(w.text()).toContain('Rest after superset')
    await w.find('form').trigger('submit')
    await flushPromises()
    const [args] = ran('routine_save') as [{ id: number; input: { exercises: { supersetGroup: number }[] } }]
    expect(args.id).toBe(4)
    expect(args.input.exercises.map((e) => e.supersetGroup)).toEqual([1, 1])
    // The list page is loaded on demand.
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/routines'))
  })

  it('starts an empty rest from the default', async () => {
    const { w, button } = await open('/routines/4')
    const rest = () => w.findAll<HTMLInputElement>('input[role=spinbutton]')[2]!.element.value
    const tap = async () => {
      for (const event of ['pointerdown', 'pointerup']) await button('Increase rest (s)').trigger(event, { button: 0 })
    }
    expect(rest()).toBe('')
    await tap()
    expect(rest()).toBe('90')
    await tap()
    await flushPromises()
    expect(rest()).toBe('105')
  })

  it('asks before dropping unsaved changes', async () => {
    const { w, router } = await open('/routines/4')
    await w.find('#routine-name').setValue('Changed')
    const leaving = router.push('/routines')
    await flushPromises()
    expect(confirmState.title).toBe('Discard changes?')
    settleConfirm(false)
    await leaving
    expect(router.currentRoute.value.path).toBe('/routines/4')
  })

  it('keeps the page open when saving fails', async () => {
    replies.routine_save = new Error('no')
    const { w, router } = await open('/routines/4')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/routines/4')
  })
})

describe('weekly plan', () => {
  it('saves the switch and start date, and offers no reminder outside Android', async () => {
    replies.plan_get = { startsOn: null, days: [{ weekday: 1, routineId: 4 }] }
    const { w, button } = await open('/plan')
    expect(w.text()).not.toContain('Next 14 days')
    expect(w.text()).not.toContain('Remind me')
    await w.find('#plan-on').trigger('click')
    await button('Save plan').trigger('click')
    await flushPromises()
    expect(ran('plan_save')).toEqual([{ plan: { startsOn: localDay(), days: [{ weekday: 1, routineId: 4 }] } }])
  })

  it('shows skipped and swapped days', async () => {
    replies.plan_get = { startsOn: '2027-01-04', days: [{ weekday: 1, routineId: 4 }] }
    replies.plan_dates = [
      { date: '2027-01-04', routineId: null, routineName: null, colour: null, plannedName: 'Push', change: 'skip' },
      { date: '2027-01-05', routineId: 4, routineName: 'Push', colour: null, plannedName: null, change: 'swap' },
      { date: '2027-01-06', routineId: null, routineName: null, colour: null, plannedName: null, change: null },
    ]
    const { w } = await open('/plan')
    const rows = w.findAll('ul.divide-y li').map((li) => li.text())
    expect(rows[0]).toContain('Skipped: Push')
    expect(rows[1]).toContain('Swapped')
    expect(rows[2]).toContain('Rest day')
  })
})

describe('record pages', () => {
  it('accept numbers and "new", and link back in the breadcrumbs', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
    await router.push('/routines/12')
    expect(router.currentRoute.value.name).toBe('routines-detail')
    expect(breadcrumbsFor(router.currentRoute.value).at(-1)).toEqual({ title: 'Routines', to: '/routines' })
    await router.push('/routines/abc')
    expect(router.currentRoute.value.name).toBe('not-found')
  })

  it('explain that the browser preview has no data', async () => {
    clearMocks()
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
    const { w } = await open('/routines')
    expect(w.text()).toContain('Open this in the Fitvora app')
  })
})
