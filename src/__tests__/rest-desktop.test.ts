import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { localDay } from '@/lib/dates'
import { emptySet } from '@/lib/workout'
import { saveAll, watchClose } from '@/services/closing'
import { __resetRestAlertForTests } from '@/services/restAlert'
import { syncCheckInReminders, syncPlanReminders } from '@/services/reminders'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import { useWorkoutStore } from '@/stores/workout'
import type { Workout } from '@/types/training'

/** A workout on a computer: no notifications, and closing the window ends the app at once. */
const os = vi.hoisted(() => ({ platform: 'windows', onClose: vi.fn() }))
vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => os.platform, log: async () => {} }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ onCloseRequested: os.onClose }) }))

let calls: string[] = []
let visibility: DocumentVisibilityState = 'visible'
const toneStart = vi.fn()

const current = (): Workout => ({
  id: 9, name: 'Push', routineId: null, date: localDay(), status: 'active', notes: '', startedAtMs: Date.now(), completedAtMs: null,
  elapsedMs: 0, resumedAtMs: Date.now(), restEndsAtMs: null,
  exercises: [{ id: 1, exerciseId: 1, name: 'Bench', exerciseType: 'weight_reps', supersetGroup: null, restSeconds: null, notes: '', sets: [emptySet()] }],
})

class FakeAudio {
  state = 'running'
  currentTime = 0
  destination = {}
  createOscillator() {
    const tone = { frequency: { value: 0 }, connect: (next: unknown) => next, start: toneStart, stop: () => {} }
    return tone
  }
  createGain() {
    return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (next: unknown) => next }
  }
}

beforeEach(() => {
  localStorage.clear()
  __resetStorageForTests()
  __resetRestAlertForTests()
  setActivePinia(createPinia())
  os.platform = 'windows'
  os.onClose.mockReset()
  toneStart.mockReset()
  calls = []
  visibility = 'visible'
  vi.useFakeTimers()
  vi.stubGlobal('AudioContext', FakeAudio)
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  mockIPC((cmd) => {
    calls.push(cmd)
    if (cmd.startsWith('plugin:notification|')) throw new Error('not allowed on a computer')
    if (cmd === 'workout_current') return current()
    if (cmd === 'workout_last') return []
    if (cmd === 'workout_save') return [1]
  })
})
afterEach(async () => {
  useWorkoutStore().editor.set(null)
  useWorkoutStore().skipRest()
  vi.useRealTimers()
  await flushPromises()
  clearMocks()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.each(['visible', 'hidden'] as const)('ends a rest with a sound while the window is %s', async (state) => {
  const store = useWorkoutStore()
  await store.load()
  store.startRest(60)
  visibility = state
  await vi.advanceTimersByTimeAsync(59_000)
  expect(toneStart).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(2000)
  expect(toneStart).toHaveBeenCalledTimes(2)
})

it('uses no notification, also with the settings of a phone', async () => {
  Object.assign(useSettingsStore().settings, { restNotify: true, restVibrate: true, planReminder: true, checkIn: true })
  await Promise.all([syncPlanReminders(), syncCheckInReminders()])
  const store = useWorkoutStore()
  await store.load()
  store.startRest(5)
  store.onReturn()
  await vi.advanceTimersByTimeAsync(6000)
  expect(calls.filter((c) => c.startsWith('plugin:notification|'))).toEqual([])
})

it('saves the last change before the window closes', async () => {
  await watchClose()
  const store = useWorkoutStore()
  await store.load()
  store.editor.list.value.items[0]!.sets[0]!.reps = 77
  await Promise.resolve()
  expect(calls).not.toContain('workout_save')
  await os.onClose.mock.calls[0]![0]()
  expect(calls).toContain('workout_save')
})

it('closes the window also when saving hangs', async () => {
  mockIPC((cmd) => (cmd === 'workout_current' ? current() : cmd === 'workout_last' ? [] : new Promise(() => {})))
  const store = useWorkoutStore()
  await store.load()
  store.editor.name.value = 'Changed'
  const done = vi.fn()
  void saveAll().then(done)
  await vi.advanceTimersByTimeAsync(3100)
  expect(done).toHaveBeenCalled()
})

it('leaves closing to Android', async () => {
  os.platform = 'android'
  await watchClose()
  expect(os.onClose).not.toHaveBeenCalled()
})
