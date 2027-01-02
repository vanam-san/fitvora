import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import { describeBackup, describeImport } from '@/lib/dataSummary'
import DataSettings from '@/pages/settings/DataSettings.vue'
import FirstRunSetup from '@/pages/setup/FirstRunSetup.vue'
import { __resetStorageForTests, appStorage, flushStorage } from '@/services/storage'
import { showDataNotice } from '@/services/userData'
import { useSettingsStore } from '@/stores/settings'
import type { ImportSummary } from '@/types/data'

const picker = vi.hoisted(() => ({ location: null as string | null, names: [] as string[] }))
vi.mock('@/composables/usePlatform', async (original) => ({ ...(await original<object>()), isTauri: () => true }))
vi.mock('@/services/native', async (original) => ({
  ...(await original<object>()),
  log: async () => {},
  pickLocation: async () => picker.location,
  saveLocation: async (name: string) => (picker.names.push(name), picker.location),
}))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const none = { added: 0, kept: 0 }
const summary = (part: Partial<ImportSummary> = {}): ImportSummary => ({
  workouts: none, routines: none, exercises: none, categories: none, foodEntries: none, foods: none, meals: none,
  measurements: none, measurementTypes: none, goals: none, stepDays: none, profile: none, weeklyPlan: none, ...part,
})
const contents = { workouts: 12, routines: 1, foodEntries: 40, measurements: 0, stepDays: 0, lastDate: '2027-01-04' }

let calls: [string, unknown][] = []
let replies: Record<string, unknown> = {}
const reload = vi.fn()
const called = () => calls.map(([cmd]) => cmd)

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  vi.stubGlobal('location', { ...window.location, reload })
  sessionStorage.clear()
  localStorage.clear()
  __resetStorageForTests('sqlite')
  setActivePinia(createPinia())
  picker.location = 'content://picked/1'
  picker.names = []
  calls = []
  replies = { backup_inspect: contents, undo_status: null }
  mockIPC(async (cmd, args) => {
    calls.push([cmd, args])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    return reply ?? null
  })
})
afterEach(() => {
  settleConfirm(false)
  clearMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function open() {
  const page = mount(DataSettings)
  await flushPromises()
  // The settings store saves its defaults on first use.
  await flushStorage()
  calls = calls.filter(([cmd]) => cmd !== 'kv_set')
  const press = async (label: string) => {
    await page.findAll('button').find((b) => b.text() === label)!.trigger('click')
    await flushPromises()
  }
  return { page, press }
}
async function answer(ok: boolean) {
  settleConfirm(ok)
  await flushPromises()
}

describe('summaries', () => {
  it('describes a backup and an import', () => {
    expect(describeBackup(contents)).toBe('12 workouts, 1 routine, 40 food entries and 0 measurements, up to Jan 4, 2027')
    expect(describeImport(summary({ workouts: { added: 2, kept: 5 }, weeklyPlan: { added: 1, kept: 0 } }))).toBe('2 workouts and 1 weekly plan')
    expect(describeImport(summary({ meals: { added: 2, kept: 0 } }))).toBe('2 meal presets')
    expect(describeImport(summary({ exercises: { added: 0, kept: 170 } }))).toBe('')
  })
})

describe('Your data', () => {
  it('saves each kind of file where the user chose', async () => {
    const { press } = await open()
    for (const label of ['Back up', 'Everything (JSON)', 'Workouts (CSV)', 'Food (CSV)', 'Measurements (CSV)']) await press(label)
    expect(picker.names).toEqual([
      'Fitvora-backup-2027-01-13-120000.db', 'Fitvora-2027-01-13-120000.json', 'Fitvora-workouts-2027-01-13-120000.csv', 'Fitvora-food-2027-01-13-120000.csv', 'Fitvora-measurements-2027-01-13-120000.csv',
    ])
    const target = picker.location
    expect(calls.filter(([cmd]) => /^(backup|export)/.test(cmd))).toEqual([
      ['backup_save', { target }], ['export_json', { target }],
      ['export_csv', { table: 'workouts', target }], ['export_csv', { table: 'food', target }], ['export_csv', { table: 'measurements', target }],
    ])
    expect(toast.success).toHaveBeenCalledTimes(5)
  })

  it('writes settings that are still waiting before a backup', async () => {
    const { press } = await open()
    appStorage.setItem('fitvora:settings', '{}')
    await press('Back up')
    // Steps the counter still holds go into the file too.
    expect(called()).toEqual(['undo_status', 'kv_set', 'steps_sync', 'steps_days', 'backup_save'])
  })

  it('does nothing when the picker is closed', async () => {
    picker.location = null
    const { press } = await open()
    for (const label of ['Back up', 'Restore a backup', 'Import a file']) await press(label)
    expect(called()).toEqual(['undo_status'])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('restores only after the user agrees, then loads the app again', async () => {
    const { press } = await open()
    await press('Restore a backup')
    expect(confirmState.description).toContain('12 workouts')
    expect(confirmState).toMatchObject({ title: 'Replace everything with this backup?', confirmLabel: 'Replace everything', destructive: true })
    expect(confirmState.description).toContain('Everything now in Fitvora on this device will be deleted')
    await answer(false)
    expect(called()).not.toContain('backup_restore')

    await press('Restore a backup')
    await answer(true)
    expect(called()).toContain('backup_restore')
    expect(reload).toHaveBeenCalledOnce()
    // Settings in memory are older than the restored ones.
    calls = []
    appStorage.setItem('fitvora:settings', '{"old":true}')
    await flushStorage()
    expect(called()).toEqual([])

    showDataNotice()
    showDataNotice()
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('Backup restored')
  })

  it('warns before a restore even when confirmations for deleting are off', async () => {
    useSettingsStore().settings.confirmDeletes = false
    const { page, press } = await open()
    expect(page.text()).toContain('Restoring replaces everything in the app')
    await press('Restore a backup')
    expect(confirmState.open).toBe(true)
    expect(called()).not.toContain('backup_restore')
  })

  it('shows why a file was refused and keeps the data', async () => {
    replies.backup_inspect = new Error('This file is not a Fitvora backup.')
    const { press } = await open()
    await press('Restore a backup')
    expect(toast.error).toHaveBeenCalledWith('Restore failed', { description: 'This file is not a Fitvora backup.' })
    expect(confirmState.open).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps saving settings when a restore fails', async () => {
    replies.backup_restore = new Error('Finish or delete the workout in progress first.')
    const { press } = await open()
    await press('Restore a backup')
    await answer(true)
    expect(reload).not.toHaveBeenCalled()
    calls = []
    appStorage.setItem('fitvora:settings', '{"new":true}')
    await flushStorage()
    expect(called()).toEqual(['kv_set'])
  })

  it('previews an import, and says when there is nothing new', async () => {
    replies.import_inspect = summary()
    const { press } = await open()
    await press('Import a file')
    expect(toast.info).toHaveBeenCalledOnce()
    expect(confirmState.open).toBe(false)

    replies.import_inspect = summary({ workouts: { added: 3, kept: 0 } })
    await press('Import a file')
    expect(confirmState.description).toContain('It adds 3 workouts.')
    await answer(true)
    expect(called()).toContain('import_apply')
    expect(reload).toHaveBeenCalledOnce()
  })

  it('offers undo only when there is a copy', async () => {
    expect((await open()).page.text()).not.toContain('Undo')
    replies.undo_status = new Date(2027, 0, 12, 9).getTime()
    const { page, press } = await open()
    expect(page.text()).toContain('Jan 12, 2027')
    await press('Undo')
    await answer(true)
    expect(called()).toContain('undo_restore')
    expect(reload).toHaveBeenCalledOnce()
  })
})

it('restores a backup during first-run setup', async () => {
  const setup = mount(FirstRunSetup)
  await setup.findAll('button').find((b) => b.text() === 'Restore a backup')!.trigger('click')
  await flushPromises()
  expect(confirmState).toMatchObject({ title: 'Restore this backup?', confirmLabel: 'Restore' })
  expect(confirmState.description).not.toContain('deleted')
  await answer(true)
  expect(called()).toContain('backup_restore')
  expect(reload).toHaveBeenCalledOnce()
})
