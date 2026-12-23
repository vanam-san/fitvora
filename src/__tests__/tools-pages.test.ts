import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { SETTINGS_STORAGE_KEY } from '@/config/settings'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([import('@/pages/tools/ToolsPage.vue'), import('@/pages/tools/ToolPage.vue'), import('@/pages/tools/OneRepMaxCalculator.vue'), import('@/pages/tools/SetCalculator.vue'), import('@/pages/tools/PlateCalculator.vue')])
}, 60_000)

beforeEach(() => {
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
})
enableAutoUnmount(afterEach)

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  const field = (label: string) => w.find<HTMLInputElement>(`input[aria-label="${label}"]`)
  const type = async (label: string, text: string) => {
    await field(label).setValue(text)
    await flushPromises()
  }
  const link = (text: string) => w.findAll('a').find((a) => a.text().includes(text))!
  const button = (text: string) => w.findAll('button').find((b) => b.text() === text)!
  return { w, router, field, type, link, button }
}

it('lists the calculators', async () => {
  const { w } = await open('/tools')
  expect(w.findAll('li a').map((a) => a.attributes('href'))).toEqual([
    '/tools/1rm-calculator',
    '/tools/set-calculator',
    '/tools/plate-calculator',
    '/tools/pace-calculator',
    '/tools/bmi-calculator',
    '/tools/calorie-calculator',
    '/tools/body-fat-calculator',
    '/tools/macro-calculator',
  ])
})

describe('1RM calculator', () => {
  it('estimates while typing and follows the formula', async () => {
    const { w, type } = await open('/tools/1rm-calculator?reps=10')
    expect(w.text()).toContain('Enter the weight and reps')
    await type('Weight (kg)', '100')
    expect(w.text()).toContain('133.33 kg')
    expect(w.findAll('tbody tr')).toHaveLength(14)
    expect(w.find('tr.bg-accent').text()).toBe('10 reps100 kg')
    useSettingsStore().settings.oneRepMaxFormula = 'oconner'
    await flushPromises()
    expect(w.text()).toContain('125 kg')
  })

  it('ignores unreadable text and numbers out of range', async () => {
    const { w, field, type } = await open('/tools/1rm-calculator?weight=-5&reps=99')
    expect(w.find('table').exists()).toBe(false)
    await type('Weight (kg)', 'abc')
    expect(field('Weight (kg)').attributes('aria-invalid')).toBe('true')
    expect(w.find('table').exists()).toBe(false)
  })

  it('passes the estimate to the set calculator and is restored on going back', async () => {
    const { w, router, field, type, link } = await open('/tools/1rm-calculator?reps=10')
    await type('Weight (kg)', '90')
    await link('Plan sets').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/tools/set-calculator')
    expect(field('1RM or working weight (kg)').element.value).toBe('120')
    router.back()
    await new Promise((done) => setTimeout(done))
    await flushPromises()
    expect(field('Weight (kg)').element.value).toBe('90')
    expect(w.text()).toContain('120 kg')
  })
})

describe('set calculator', () => {
  it('rounds each percentage to the plates and opens it in the plate calculator', async () => {
    const { w, router, link } = await open('/tools/set-calculator?weight=101&percent=62')
    const rows = w.findAll('li').map((li) => li.text())
    expect(rows).toHaveLength(14)
    expect(rows[0]).toBe('100%101 kg100 kg25 + 15')
    expect(rows).toContain('62%62.62 kg62.5 kg20 + 1.25')
    await link('62%').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/tools/plate-calculator')
    expect(w.text()).toContain('20 + 1.25')
  })

  it('marks weights lighter than the bar, and shows exact weights without plates', async () => {
    const { w } = await open('/tools/set-calculator?weight=40')
    expect(w.findAll('li').at(-1)!.text()).toBe('40%16 kgLighter than the bar')
    useSettingsStore().settings.plates.kg = []
    await flushPromises()
    expect(w.text()).toContain('No plates are selected')
    expect(w.findAll('li a')).toHaveLength(0)
  })
})

describe('plate calculator', () => {
  it('shows the load, or the closest two', async () => {
    const { w, type } = await open('/tools/plate-calculator')
    await type('Target weight, bar included (kg)', '100')
    expect(w.text()).toContain('25 + 15')
    expect(w.text()).not.toContain('Heavier')
    await type('Target weight, bar included (kg)', '101')
    expect(w.text()).toContain('Lighter100 kg')
    expect(w.text()).toContain('Heavier102.5 kg')
    await type('Target weight, bar included (kg)', '10')
    expect(w.text()).toContain('lighter than the bar, which weighs 20 kg')
  })

  it('uses and keeps the chosen bar and plates for each unit', async () => {
    const { w, field, type, button } = await open('/tools/plate-calculator')
    await type('Target weight, bar included (kg)', '95')
    await button('25').trigger('click')
    expect(button('25').attributes('aria-pressed')).toBe('false')
    await type('Bar weight (kg)', '15')
    expect(w.text()).toContain('2 × 20')
    await type('Bar weight (kg)', '')
    await field('Bar weight (kg)').trigger('blur')
    expect(field('Bar weight (kg)').element.value).toBe('15')
    const { settings } = useSettingsStore()
    expect(settings.bar).toEqual({ kg: 15, lb: 45 })
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)!)).toMatchObject({ bar: { kg: 15 }, plates: { kg: [20, 15, 10, 5, 2.5, 1.25] } })

    settings.weightUnit = 'lb'
    await flushPromises()
    expect(field('Bar weight (lb)').element.value).toBe('45')
    await type('Target weight, bar included (lb)', '225')
    expect(w.text()).toContain('2 × 45')
  })

  it('asks for plates when none are selected', async () => {
    useSettingsStore().settings.plates.kg = []
    const { w } = await open('/tools/plate-calculator?weight=100')
    expect(w.text()).toContain('Select at least one plate size')
  })
})
