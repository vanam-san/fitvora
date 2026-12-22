import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CheckInDialog from '@/components/body/CheckInDialog.vue'
import { DEFAULT_SETTINGS, sanitizeSettings } from '@/config/settings'
import { dueCheckIn, nextCheckIns, type CheckInSettings } from '@/lib/checkIn'
import { localDay } from '@/lib/dates'
import { CHECK_INS_AHEAD, checkInBlocked, reminderId, syncCheckInReminders, syncPlanReminders } from '@/services/reminders'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import { useWorkoutStore } from '@/stores/workout'

const platform = vi.hoisted(() => ({ value: 'android' }))
vi.mock('@/services/native', () => ({ runtimePlatform: () => platform.value, log: async () => {} }))

const TODAY = '2027-01-13'
const last = (days = 7, start = '2027-01-01'): CheckInSettings => ({ checkIn: true, checkInDays: days, checkInMode: 'last', checkInStart: start })
const fixed = (days = 7, start = '2027-01-01'): CheckInSettings => ({ ...last(days, start), checkInMode: 'fixed' })

describe('dueCheckIn', () => {
  it('counts from the last weigh-in', () => {
    expect(dueCheckIn(last(), '2027-01-07', TODAY)).toBeNull()
    expect(dueCheckIn(last(), '2027-01-06', TODAY)).toBe(TODAY)
    expect(dueCheckIn(last(), '2027-01-05', TODAY)).toBe('2027-01-12')
    expect(dueCheckIn(last(), TODAY, TODAY)).toBeNull()
    expect(dueCheckIn(last(1), '2027-01-12', TODAY)).toBe(TODAY)
  })

  it('stays due after missed check-ins', () => {
    expect(dueCheckIn(last(), '2026-10-01', TODAY)).not.toBeNull()
  })

  it('uses the first day until there is a weigh-in', () => {
    expect(dueCheckIn(last(7, TODAY), null, TODAY)).toBe(TODAY)
    expect(dueCheckIn(last(7, '2027-01-14'), null, TODAY)).toBeNull()
    expect(dueCheckIn(last(7, ''), null, TODAY)).toBe(TODAY)
  })

  it('keeps a fixed day whatever was logged before it', () => {
    // Check-ins on January 1, 8 and 15.
    expect(dueCheckIn(fixed(), '2027-01-07', TODAY)).toBe('2027-01-08')
    expect(dueCheckIn(fixed(), '2027-01-08', TODAY)).toBeNull()
    expect(dueCheckIn(fixed(), '2027-01-10', TODAY)).toBeNull()
    expect(dueCheckIn(fixed(), '2027-01-10', '2027-01-15')).toBe('2027-01-15')
    expect(dueCheckIn(fixed(7, '2027-02-01'), null, TODAY)).toBeNull()
  })

  it('is never due when turned off', () => {
    expect(dueCheckIn({ ...last(), checkIn: false }, null, TODAY)).toBeNull()
  })
})

describe('nextCheckIns', () => {
  const now = new Date(2027, 0, 13, 12)
  const days = (s: CheckInSettings, weighIn: string | null, at = now, count = 3) =>
    nextCheckIns(s, '07:30', weighIn, localDay(at), at, count).map(localDay)

  it('repeats at the local time across months and leaves out what is over', () => {
    expect(days(last(), '2027-01-12')).toEqual(['2027-01-19', '2027-01-26', '2027-02-02'])
    // Due today, but 07:30 is over.
    expect(days(last(), '2027-01-06')).toEqual(['2027-01-20', '2027-01-27', '2027-02-03'])
    const early = new Date(2027, 0, 13, 7, 29)
    expect(days(last(), '2027-01-06', early)[0]).toBe(TODAY)
    const [first] = nextCheckIns(last(), '07:30', '2027-01-06', TODAY, early, 1)
    expect([first!.getHours(), first!.getMinutes()]).toEqual([7, 30])
  })

  it('leaves out a fixed day that is already done', () => {
    const early = new Date(2027, 0, 15, 6)
    expect(days(fixed(), null, early)).toEqual(['2027-01-15', '2027-01-22', '2027-01-29'])
    expect(days(fixed(), '2027-01-15', early)).toEqual(['2027-01-22', '2027-01-29', '2027-02-05'])
    // Weighing in early does not move it.
    expect(days(fixed(), '2027-01-14', early)[0]).toBe('2027-01-15')
    expect(days(fixed(7, '2027-03-01'), null)).toEqual(['2027-03-01', '2027-03-08', '2027-03-15'])
  })

  it('gives whole days all year, also over clock changes', () => {
    const all = nextCheckIns(last(1), '07:30', TODAY, TODAY, now, 365)
    expect(new Set(all.map(localDay)).size).toBe(365)
    expect(all.every((d) => d.getHours() === 7 && d.getMinutes() === 30)).toBe(true)
  })

  it('gives nothing when turned off', () => {
    expect(days({ ...last(), checkIn: false }, null)).toEqual([])
  })
})

describe('check-in settings', () => {
  it('is off by default and drops invalid values', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ checkIn: false, checkInDays: 7, checkInMode: 'last' })
    const bad = { checkIn: 1, checkInDays: 0, checkInMode: 'x', checkInStart: '2027-02-29', checkInTime: '25:00' }
    expect(sanitizeSettings(bad)).toEqual(DEFAULT_SETTINGS)
    const good = { checkIn: true, checkInDays: 90, checkInMode: 'fixed', checkInStart: '2028-02-29', checkInTime: '21:15' }
    expect(sanitizeSettings(good)).toMatchObject(good)
    expect(sanitizeSettings({ checkInDays: 91 }).checkInDays).toBe(7)
    expect(sanitizeSettings({ checkInDays: 1.5 }).checkInDays).toBe(7)
  })
})

type Args = Record<string, unknown>
let calls: [string, Args][] = []
let permission = 'granted'
let latest: { date: string; value: number } | null = null
let workout: unknown = null
let failSave = false

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  permission = 'granted'
  latest = null
  workout = null
  failSave = false
  platform.value = 'android'
  mockIPC((cmd, args) => {
    calls.push([cmd, args as Args])
    if (cmd.endsWith('permission_state')) return { permissionState: permission }
    if (cmd === 'weigh_in_last') return { typeId: 1, latest }
    if (cmd === 'measurement_types' || cmd === 'plan_dates') return []
    if (cmd === 'workout_current') return workout
    if (cmd === 'measurement_add') {
      if (failSave) throw 'disk full'
      latest = args ? { date: TODAY, value: 80 } : null
      return 5
    }
  })
})
enableAutoUnmount(afterEach)
afterEach(async () => {
  await flushPromises()
  vi.useRealTimers()
  clearMocks()
})
const ran = (name: string) => calls.filter(([cmd]) => cmd.endsWith(name)).map(([, args]) => args)

describe('syncCheckInReminders', () => {
  it('sets the next check-ins and leaves training reminders alone', async () => {
    Object.assign(useSettingsStore().settings, last())
    latest = { date: '2027-01-12', value: 80 }
    await syncCheckInReminders()
    const [cancelled] = ran('|cancel') as { notifications: number[] }[]
    expect(cancelled!.notifications).toHaveLength(CHECK_INS_AHEAD)
    const [batch] = ran('|batch') as { notifications: { id: number; sourceJson: string; schedule: { at: { date: Date } } }[] }[]
    expect(batch!.notifications.map((n) => n.id)).toEqual(cancelled!.notifications)
    expect(localDay(batch!.notifications[0]!.schedule.at.date)).toBe('2027-01-19')
    // The copy that a restart brings back.
    expect(JSON.parse(batch!.notifications[0]!.sourceJson)).toMatchObject({ id: 2_000_000, title: 'Weight check-in' })

    await syncPlanReminders()
    const plan = (ran('|cancel').at(-1) as { notifications: number[] }).notifications
    expect(plan).toContain(reminderId(TODAY))
    expect(plan.filter((id) => cancelled!.notifications.includes(id))).toEqual([])
    expect(reminderId('2100-01-01')).toBeLessThan(2_000_000)
  })

  it('removes them when it is off or blocked', async () => {
    await syncCheckInReminders()
    expect(ran('|cancel')).toHaveLength(1)
    expect(checkInBlocked.value).toBe(false)
    useSettingsStore().settings.checkIn = true
    permission = 'denied'
    await syncCheckInReminders()
    expect(checkInBlocked.value).toBe(true)
    expect(ran('|cancel')).toHaveLength(2)
    expect(ran('|batch')).toEqual([])
  })
})

describe('check-in pop-up', () => {
  const body = new DOMWrapper(document.body)
  const dialog = () => body.find('[role=dialog]')
  const button = (text: string) => body.findAll('button').find((b) => b.text() === text)!
  const comeBack = async () => {
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
  }
  async function open(settings: Partial<CheckInSettings> = {}) {
    Object.assign(useSettingsStore().settings, last(), settings)
    const w = mount(CheckInDialog, { attachTo: document.body })
    await flushPromises()
    return w
  }

  it('waits for the workout to be read, then asks and logs the weight for today', async () => {
    latest = { date: '2027-01-01', value: 81.5 }
    useSettingsStore().settings.weightUnit = 'lb'
    await open()
    expect(dialog().exists()).toBe(false)
    await useWorkoutStore().load()
    await flushPromises()
    expect(dialog().text()).toContain('Last time: 179.68 lb')
    expect(button('Save').attributes('disabled')).toBeDefined()
    await dialog().find('input').setValue('180')
    await dialog().find('form').trigger('submit')
    await flushPromises()
    const [added] = ran('measurement_add') as { typeId: number; input: { date: string; value: number } }[]
    expect(added).toMatchObject({ typeId: 1, input: { date: TODAY, notes: '' } })
    expect(added!.input.value).toBeCloseTo(81.6466, 3)
    expect(dialog().exists()).toBe(false)
    // The reminders move with the weigh-in.
    expect(ran('|batch')).toHaveLength(1)
    await comeBack()
    expect(dialog().exists()).toBe(false)
  })

  it('asks again the next day after "Later"', async () => {
    await useWorkoutStore().load()
    await open()
    await button('Later').trigger('click')
    await comeBack()
    expect(dialog().exists()).toBe(false)
    vi.setSystemTime(new Date(2027, 0, 14, 6))
    await comeBack()
    expect(dialog().exists()).toBe(true)
  })

  it('keeps what was typed when saving fails', async () => {
    failSave = true
    await useWorkoutStore().load()
    await open()
    await dialog().find('input').setValue('80')
    await dialog().find('form').trigger('submit')
    await flushPromises()
    expect(dialog().find('input').element.value).toBe('80')
  })

  it('does not ask during a workout, when off, or when nothing is due', async () => {
    const store = useWorkoutStore()
    await store.load()
    latest = { date: '2027-01-12', value: 80 }
    const w = await open()
    expect(dialog().exists()).toBe(false)
    w.unmount()

    latest = null
    const off = await open({ checkIn: false })
    expect(dialog().exists()).toBe(false)
    off.unmount()
    expect(ran('weigh_in_last')).toHaveLength(1)

    workout = {
      id: 1, routineId: null, name: 'Push', date: TODAY, status: 'active', startedAt: 1, finishedAt: null, pausedAt: null,
      pausedSeconds: 0, restEndsAt: null, notes: '', exercises: [],
    }
    await store.load()
    expect(store.active).toBe(true)
    await open()
    expect(dialog().exists()).toBe(false)
  })
})
