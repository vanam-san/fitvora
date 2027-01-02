import { mount } from '@vue/test-utils'
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { APPEARANCE_STORAGE_KEY, DEFAULT_APPEARANCE, sanitizeAppearance } from '@/config/appearance'
import { useAppearanceStore } from '@/stores/appearance'

const native = vi.hoisted(() => ({ platform: 'web', bars: [] as boolean[] }))
vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => native.platform }))
vi.mock('@/services/db', async (original) => ({ ...(await original<object>()), db: { systemBarsDark: async (dark: boolean) => void native.bars.push(dark) } }))

const TestDialog = defineComponent({
  props: { open: Boolean },
  setup: (props) => () => h(Dialog, { open: props.open }, () => h(DialogContent, { 'aria-describedby': undefined }, () => h(DialogTitle, () => 'A dialog'))),
})

describe('sanitizeAppearance', () => {
  it('returns defaults for garbage input', () => {
    expect(sanitizeAppearance(null)).toEqual(DEFAULT_APPEARANCE)
    expect(sanitizeAppearance('x')).toEqual(DEFAULT_APPEARANCE)
  })

  it('keeps valid fields and replaces invalid ones individually', () => {
    expect(sanitizeAppearance({ mode: 'dark', accent: 'neon', radius: 9, sidebarOpen: false })).toEqual({
      mode: 'dark',
      accent: DEFAULT_APPEARANCE.accent,
      radius: DEFAULT_APPEARANCE.radius,
      sidebarOpen: false,
    })
  })
})

describe('appearance store', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    native.platform = 'web'
    native.bars = []
    setActivePinia(createPinia())
  })

  // A store of an earlier test would answer to the same saved theme.
  afterEach(() => disposePinia(getActivePinia()!))

  it('applies dark mode, accent and radius to <html>', async () => {
    const store = useAppearanceStore()
    store.setMode('dark')
    store.setAccent('rose')
    store.setRadius(0.3)
    await nextTick()
    const root = document.documentElement
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.dataset.accent).toBe('rose')
    expect(root.style.getPropertyValue('--radius')).toBe('0.3rem')
  })

  it('persists preferences to localStorage', async () => {
    const store = useAppearanceStore()
    store.setMode('light')
    store.setAccent('teal')
    await nextTick()
    const saved = JSON.parse(localStorage.getItem(APPEARANCE_STORAGE_KEY) ?? '{}')
    expect(saved).toMatchObject({ mode: 'light', accent: 'teal' })
  })

  it('restores sanitized preferences on startup', () => {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify({ mode: 'dark', accent: 'green', radius: 1 }))
    const store = useAppearanceStore()
    expect(store.mode).toBe('dark')
    expect(store.accent).toBe('green')
    expect(store.radius).toBe(1)
    expect(store.isDark).toBe(true)
  })

  it('toggleDark flips between explicit light and dark', () => {
    const store = useAppearanceStore()
    store.setMode('light')
    store.toggleDark()
    expect(store.mode).toBe('dark')
    store.toggleDark()
    expect(store.mode).toBe('light')
  })

  it('keeps the icons of the Android bars readable on the theme of the app', async () => {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify({ mode: 'dark' }))
    native.platform = 'android'
    const store = useAppearanceStore()
    expect(native.bars).toEqual([true])
    store.setAccent('rose')
    await nextTick()
    store.setMode('light')
    await nextTick()
    expect(native.bars).toEqual([true, false])
  })

  it('makes the icons of the Android bars light while a dialog darkens the screen', async () => {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify({ mode: 'light' }))
    native.platform = 'android'
    useAppearanceStore()
    const dialog = mount(TestDialog, { attachTo: document.body })
    expect(native.bars).toEqual([false])
    await dialog.setProps({ open: true })
    await vi.waitFor(() => expect(native.bars).toEqual([false, true]))
    await dialog.setProps({ open: false })
    await vi.waitFor(() => expect(native.bars).toEqual([false, true, false]))
    dialog.unmount()
  })

  it('leaves the bars alone outside Android', () => {
    useAppearanceStore()
    expect(native.bars).toEqual([])
  })

  it('clamps out-of-range radius values', () => {
    const store = useAppearanceStore()
    store.setRadius(-2)
    expect(store.radius).toBe(DEFAULT_APPEARANCE.radius)
  })
})
