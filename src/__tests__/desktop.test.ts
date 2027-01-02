import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Component } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import CheckInCard from '@/components/body/CheckInCard.vue'
import StepCounterCard from '@/components/steps/StepCounterCard.vue'
import { emptySet } from '@/lib/workout'
import RestTimerSettings from '@/pages/settings/RestTimerSettings.vue'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import type { Workout } from '@/types/training'
import { NO_STEPS } from './ipcDefaults'

/** What is different on a computer. The other tests run as the Android app. */
const os = vi.hoisted(() => ({ platform: 'windows' }))
vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => os.platform, log: async () => {} }))

let calls: string[] = []
const finished: Workout = {
  id: 9, name: 'Push', routineId: null, date: '2027-01-04', status: 'completed', notes: '', startedAtMs: 1, completedAtMs: 60_001,
  elapsedMs: 60_000, resumedAtMs: null, restEndsAtMs: null,
  exercises: [{ id: 1, exerciseId: 1, name: 'Bench', exerciseType: 'weight_reps', supersetGroup: null, restSeconds: null, notes: '', sets: [{ ...emptySet(), weightKg: 60, reps: 8, done: true }] }],
}

beforeEach(() => {
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  os.platform = 'windows'
  calls = []
  const replies: Record<string, unknown> = {
    ...NO_STEPS,
    workout_get: finished,
    workout_records: [],
    measurement_types: [],
    profile_get: { heightCm: null, sex: null, bornOn: null, activity: null, aim: null },
    goal_list: { exercises: [], targets: { workoutsPerWeek: null, calories: null, protein: null, carbohydrates: null, fat: null, fibre: null, stepsPerDay: null } },
    'plugin:notification|permission_state': { permissionState: 'granted' },
  }
  mockIPC((cmd) => {
    calls.push(cmd)
    return replies[cmd]
  })
})
enableAutoUnmount(afterEach)
afterEach(() => {
  clearMocks()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function show(component: Component): Promise<string> {
  const w = mount(component, { attachTo: document.body })
  await flushPromises()
  return w.text()
}

it('copies a workout as text, because there is no share menu', async () => {
  const writeText = vi.fn(async (_text: string) => {})
  vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard)
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push('/history/9')
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.text()).toContain('Copy as text'), 15_000)
  expect(w.text()).not.toContain('Share')
  await w.findAll('button').find((b) => b.text() === 'Copy as text')!.trigger('click')
  await flushPromises()
  expect(writeText.mock.calls[0]![0]).toContain('1. 60 kg × 8')
  expect(calls).not.toContain('share_text')
}, 20_000)

it('offers only the sound when a rest is over', async () => {
  const desktop = await show(RestTimerSettings)
  expect(desktop).toContain('Play a sound')
  expect(desktop).not.toMatch(/Vibrate|notification/)
  os.platform = 'android'
  expect(await show(RestTimerSettings)).toMatch(/Vibrate[\s\S]*Show a notification/)
})

it('asks for the weight when the app opens, without a notification', async () => {
  useSettingsStore().settings.checkIn = true
  const desktop = await show(CheckInCard)
  expect(desktop).toContain('A question when you open the app.')
  expect(desktop).not.toContain('notification')
  os.platform = 'android'
  expect(await show(CheckInCard)).toContain('Time of the notification')
})

it('says where steps come from', async () => {
  expect(await show(StepCounterCard)).toContain('Only the Android app counts steps.')
  os.platform = 'android'
  expect(await show(StepCounterCard)).toContain('This device has no step sensor.')
})
