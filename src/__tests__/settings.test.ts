import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, SETUP_STORAGE_KEY, sanitizeSettings } from '@/config/settings'
import FirstRunSetup from '@/pages/setup/FirstRunSetup.vue'
import { db } from '@/services/db'
import { __resetStorageForTests, flushStorage } from '@/services/storage'
import { useAppearanceStore } from '@/stores/appearance'
import { useSettingsStore } from '@/stores/settings'
import { useSetupStore } from '@/stores/setup'

beforeEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
})

describe('sanitizeSettings', () => {
  it('adds defaults to settings saved before units and the rest timer existed', () => {
    const { locale, weekStartsOn, timeFormat, motion, confirmDeletes } = DEFAULT_SETTINGS
    const old = { locale, weekStartsOn, timeFormat, motion, confirmDeletes, startPage: '/body' }
    expect(sanitizeSettings(old)).toEqual({ ...DEFAULT_SETTINGS, startPage: '/body' })
  })

  it('replaces invalid values one by one', () => {
    const raw = { weightUnit: 'stone', distanceUnit: 'mi', restSeconds: 90.5, restSound: 'yes', restVibrate: false }
    expect(sanitizeSettings(raw)).toEqual({ ...DEFAULT_SETTINGS, distanceUnit: 'mi', restVibrate: false })
    for (const restSeconds of [0, -15, 3601, '90', null, Number.NaN]) {
      expect(sanitizeSettings({ restSeconds }).restSeconds).toBe(DEFAULT_SETTINGS.restSeconds)
    }
  })
})

describe('persistence', () => {
  it('writes changed settings to SQLite and reads them back', async () => {
    const saved: Record<string, string> = {}
    vi.spyOn(db, 'kvSet').mockImplementation(async (_ns, key, value) => void (saved[key] = value))
    __resetStorageForTests('sqlite')
    const store = useSettingsStore()
    store.settings.weightUnit = 'lb'
    store.settings.restSeconds = 120
    await nextTick()
    await flushStorage()

    __resetStorageForTests('sqlite', saved)
    setActivePinia(createPinia())
    expect(useSettingsStore().settings).toMatchObject({ weightUnit: 'lb', restSeconds: 120 })
  })
})

describe('first-run setup', () => {
  const button = (w: ReturnType<typeof mount>, text: string) => w.findAll('button').find((b) => b.text() === text)!

  it('saves the choices, shows once and survives a settings reset', async () => {
    const w = mount(FirstRunSetup, { attachTo: document.body })
    await button(w, 'Pounds').trigger('click')
    await button(w, 'Next').trigger('click')
    await button(w, 'Dark').trigger('click')
    await button(w, 'Next').trigger('click')
    expect(w.text()).toContain('Rest between sets')
    expect(useSetupStore().done).toBe(false)
    await button(w, 'Start').trigger('click')

    expect(useSetupStore().done).toBe(true)
    expect(useAppearanceStore().mode).toBe('dark')
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)!)).toMatchObject({ weightUnit: 'lb' })
    useSettingsStore().reset()
    setActivePinia(createPinia())
    expect(useSetupStore().done).toBe(true)
    w.unmount()
  })

  it('can be skipped', async () => {
    const w = mount(FirstRunSetup)
    await button(w, 'Skip').trigger('click')
    expect(localStorage.getItem(SETUP_STORAGE_KEY)).not.toBeNull()
    expect(useSettingsStore().settings).toEqual(DEFAULT_SETTINGS)
    w.unmount()
  })

  it('goes back one step on Escape, which the Android back button sends', async () => {
    const w = mount(FirstRunSetup, { attachTo: document.body })
    expect(w.attributes('data-state')).toBe('closed')
    await button(w, 'Next').trigger('click')
    expect(w.attributes('data-state')).toBe('open')
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(w.text()).toContain('Step 1 of 3')
    w.unmount()
  })
})
