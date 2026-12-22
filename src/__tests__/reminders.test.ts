import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { localDay } from '@/lib/dates'
import { buildReminders, reminderId, remindersBlocked, syncPlanReminders } from '@/services/reminders'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import type { PlanDate } from '@/types/training'

const platform = vi.hoisted(() => ({ value: 'android' }))
vi.mock('@/services/native', () => ({ runtimePlatform: () => platform.value, log: async () => {} }))

const day = (date: string, routineName: string | null, change: PlanDate['change'] = null): PlanDate => ({
  date, routineId: routineName ? 1 : null, routineName, colour: null, plannedName: null, change,
})

describe('buildReminders', () => {
  it('covers training days at the local time and leaves out rest, skipped and past ones', () => {
    const dates = [day('2027-01-04', 'Push'), day('2027-01-05', null), day('2027-01-06', null, 'skip'), day('2027-01-07', 'Pull', 'swap')]
    const at = (now: Date) => buildReminders(dates, '07:30', now).map((r) => [r.body, r.schedule?.at?.date])
    const push = new Date(2027, 0, 4, 7, 30)
    const pull = new Date(2027, 0, 7, 7, 30)
    expect(at(new Date(2027, 0, 4, 7, 29))).toEqual([['Push', push], ['Pull', pull]])
    expect(at(push)).toEqual([['Pull', pull]])
  })

  it('gives every day its own id', () => {
    expect(reminderId('2027-01-05') - reminderId('2027-01-04')).toBe(1)
    expect(Number.isInteger(reminderId('2028-02-29'))).toBe(true)
  })
})

describe('syncPlanReminders', () => {
  let calls: [string, unknown][] = []
  let permission = 'granted'
  const tomorrow = () => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return localDay(d)
  }

  beforeEach(() => {
    localStorage.clear()
    __resetStorageForTests()
    setActivePinia(createPinia())
    calls = []
    permission = 'granted'
    platform.value = 'android'
    mockIPC((cmd, args) => {
      calls.push([cmd, args])
      if (cmd.endsWith('permission_state')) return { permissionState: permission }
      if (cmd === 'plan_dates') return [day(tomorrow(), 'Push')]
    })
  })
  afterEach(clearMocks)

  const ran = (name: string) => calls.filter(([cmd]) => cmd.endsWith(name)).map(([, args]) => args)

  it('replaces its own reminders and leaves other notifications alone', async () => {
    useSettingsStore().settings.planReminder = true
    await syncPlanReminders()
    const [cancelled] = ran('|cancel') as [{ notifications: number[] }]
    expect(cancelled.notifications).toContain(reminderId(localDay()))
    expect(cancelled.notifications).toContain(reminderId(tomorrow()))
    expect(cancelled.notifications.every((id) => id > 1_000_000)).toBe(true)
    expect(ran('|batch')).toMatchObject([{ notifications: [{ id: reminderId(tomorrow()), body: 'Push' }] }])
    const order = calls.map(([cmd]) => cmd).filter((cmd) => /cancel|batch/.test(cmd))
    expect(order[0]).toContain('cancel')
  })

  it('sends the copy the plugin restores after a restart', () => {
    const [reminder] = buildReminders([day('2027-01-04', 'Push')], '07:30', new Date(2027, 0, 1))
    const { sourceJson, ...rest } = reminder!
    expect(JSON.parse(sourceJson)).toEqual(JSON.parse(JSON.stringify(rest)))
    expect(JSON.parse(sourceJson).schedule.at.date).toBe(new Date(2027, 0, 4, 7, 30).toISOString())
  })

  it('only removes them when the reminder is off', async () => {
    await syncPlanReminders()
    expect(ran('|cancel')).toHaveLength(1)
    expect(ran('|batch')).toEqual([])
  })

  it('reports when Android blocks notifications', async () => {
    useSettingsStore().settings.planReminder = true
    permission = 'denied'
    await syncPlanReminders()
    expect(remindersBlocked.value).toBe(true)
    expect(ran('|batch')).toEqual([])
  })

  it('does nothing outside Android', async () => {
    platform.value = 'web'
    await syncPlanReminders()
    expect(calls).toEqual([])
  })
})
