import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { useBodyStore } from '@/stores/body'
import { useGoalsStore } from '@/stores/goals'
import { useProfileStore } from '@/stores/profile'
import { useSettingsStore } from '@/stores/settings'
import type { MeasurementType } from '@/types/body'

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => void (await import('@/pages/tools/ToolPage.vue')), 60_000)
beforeEach(() => {
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
})
afterEach(() => void vi.useRealTimers())
enableAutoUnmount(afterEach)

const measured = (key: string, unit: string, value: number): MeasurementType => ({
  id: value, key, name: key, unit, visible: true, entries: 1, latest: { date: '2027-01-10', value }, previous: null, goal: null,
})
function knowMe(bornOn = '1987-01-01') {
  useProfileStore().profile = { heightCm: 168, sex: 'female', bornOn, activity: 'sedentary', aim: 'maintain' }
  useBodyStore().types = [measured('weight', 'kg', 90.7), measured('neck', 'cm', 33), measured('waist', 'cm', 90), measured('hips', 'cm', 110)]
}

async function open(slug: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(`/tools/${slug}`)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  const field = (label: string) => w.find<HTMLInputElement>(`input[aria-label="${label}"]`)
  const type = async (label: string, text: string) => {
    await field(label).setValue(text)
    await flushPromises()
  }
  const press = async (text: string) => {
    await w.findAll('button').find((b) => b.text() === text)!.trigger('click')
    await flushPromises()
  }
  return { w, router, field, type, press, result: () => w.find('[aria-live="polite"]').text() }
}

describe('BMI calculator', () => {
  it('works from typed values alone', async () => {
    const { w, type, result } = await open('bmi-calculator')
    expect(result()).toContain('Enter a weight and a height.')
    await type('Weight (kg)', '80')
    await type('Height (cm)', '180')
    expect(result()).toContain('24.7')
    expect(result()).toContain('60 to 81 kg')
    expect(w.find('tr.bg-accent').text()).toContain('Healthy weight')
  })

  it('starts with what the app knows and never changes it', async () => {
    knowMe()
    const { field, type, result } = await open('bmi-calculator')
    expect(field('Weight (kg)').element.value).toBe('90.7')
    expect(result()).toContain('32.1')
    await type('Weight (kg)', '65')
    expect(result()).toContain('23')
    expect(useBodyStore().weight!.latest!.value).toBe(90.7)
  })

  it('shows feet and inches to people who use pounds', async () => {
    knowMe()
    useSettingsStore().settings.weightUnit = 'lb'
    const { w } = await open('bmi-calculator')
    expect(w.find('[aria-label="Height, feet"]').text()).toContain('5 ft')
    expect(w.text()).toContain('Weight (lb)')
  })

  it('shows no estimate to minors, like the other body calculators', async () => {
    knowMe('2012-01-01')
    for (const slug of ['bmi-calculator', 'calorie-calculator', 'body-fat-calculator']) {
      const { w } = await open(slug)
      expect(w.text(), slug).toContain('not shown for people under 18')
      expect(w.find('input').exists(), slug).toBe(false)
      w.unmount()
    }
  })
})

describe('calorie calculator', () => {
  it('fills in the profile and passes the calories to the macro calculator', async () => {
    knowMe()
    const { w, router, result } = await open('calorie-calculator')
    expect(result()).toContain('At rest1,600 kcal')
    expect(result()).toContain('With this activity1,920 kcal')
    await w.find('a[href*="macro-calculator"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/tools/macro-calculator?calories=1920')
    expect(result()).toContain('1,920 kcal')
  })

  it('follows the choices without saving them', async () => {
    knowMe()
    const { press, result } = await open('calorie-calculator')
    await press('Gain')
    expect(result()).toContain('2,220 kcal')
    await press('Male')
    expect(result()).toContain('At rest1,760 kcal')
    expect(useProfileStore().profile).toMatchObject({ sex: 'female', aim: 'maintain' })
  })
})

describe('body fat calculator', () => {
  it('asks men for no hips and matches the published example', async () => {
    const { w, type, press, field, result } = await open('body-fat-calculator')
    await press('Male')
    expect(field('Hips (cm)').exists()).toBe(false)
    await type('Height (cm)', '182.88')
    await type('Neck (cm)', '38.6')
    await type('Waist (cm)', '102.1')
    expect(result()).toContain('26.8%')
    expect(result()).not.toContain('of fat')
    await type('Weight, optional (kg)', '100')
    expect(result()).toContain('26.8 kg of fat and 73.2 kg')
    await type('Waist (cm)', '30')
    expect(w.text()).toContain('do not fit together')
  })

  it('uses the last measurements, and inches for people who use pounds', async () => {
    knowMe()
    useSettingsStore().settings.weightUnit = 'lb'
    const { field, result } = await open('body-fat-calculator')
    expect(field('Neck (in)').element.value).toBe('12.99')
    expect(result()).toMatch(/\d%/)
  })
})

describe('macro calculator', () => {
  it('starts with the calorie goal and splits it', async () => {
    knowMe()
    useGoalsStore().targets.calories = 2000
    const { w, press, result } = await open('macro-calculator')
    expect(result()).toContain('Protein 20%100 g')
    expect(result()).toContain('Carbs 50%250 g')
    expect(result()).toContain('Fat 30%67 g')
    expect(result()).toContain('1.1 g for each kilogram')
    await press('More protein')
    expect(result()).toContain('Protein 30%150 g')
    expect(w.text()).not.toContain('Protein %')
    expect(useGoalsStore().targets.calories).toBe(2000)
  })

  it('says when an own split is more than everything', async () => {
    const { router, press, result } = await open('macro-calculator')
    expect(result()).toContain('Enter the calories of a day.')
    await press('Your own')
    await router.replace({ query: { calories: '2000', split: 'own', protein: '60', fat: '50' } })
    await flushPromises()
    expect(result()).toContain('more than 100%')
  })
})

describe('pace calculator', () => {
  it('works out pace, time and distance', async () => {
    const { w, field, type, press, result } = await open('pace-calculator')
    await press('5 km')
    await type('Time', '2000')
    expect(result()).toContain('4:00 /km')
    expect(result()).toContain('15 km/h')
    expect(w.findAll('tbody tr').map((r) => r.text())[1]).toContain('41:42')
    await press('Time')
    await type('Pace (min/km)', '5:00')
    expect(result()).toContain('25:00')
    await press('Distance')
    expect(field('Distance (km)').exists()).toBe(false)
    expect(result()).toContain('4 km')
  })

  it('uses miles', async () => {
    useSettingsStore().settings.distanceUnit = 'mi'
    const { type, result } = await open('pace-calculator')
    await type('Distance (mi)', '2')
    await type('Time', '16:00')
    expect(result()).toContain('8:00 /mi')
    expect(result()).toContain('7.5 mph')
  })
})
