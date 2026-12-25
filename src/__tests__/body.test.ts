import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import { chartPoints, goalText, measurementChart, measureText } from '@/lib/body'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import { useSettingsStore } from '@/stores/settings'
import type { MeasurementType } from '@/types/body'
import { NO_STEPS } from './ipcDefaults'

vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => 'android', log: async () => {} }))
// The test page has no canvas to draw on.
vi.mock('@/components/charts/EChart.vue', () => ({ default: { props: ['label'], template: '<div role="img" :aria-label="label" />' } }))

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([import('@/pages/body/BodyPage.vue'), import('@/pages/body/MeasurementPage.vue'), import('@/pages/body/MeasurementsPage.vue')])
}, 60_000)

const TODAY = '2027-01-13'
const weight: MeasurementType = {
  id: 1, key: 'weight', name: 'Weight', unit: 'kg', visible: true, entries: 2,
  latest: { date: '2027-01-12', value: 80 }, previous: { date: '2027-01-05', value: 81.5 },
  goal: { direction: 'decrease', target: 75 },
}
const waist: MeasurementType = { ...weight, id: 6, key: 'waist', name: 'Waist', unit: 'cm', entries: 0, latest: null, previous: null, goal: null }
const wrist: MeasurementType = { ...waist, id: 16, key: null, name: 'Wrist', visible: false }

describe('measurement text', () => {
  const kg = measureText('kg', 'kg', 'en-US')
  const lb = measureText('kg', 'lb', 'en-US')
  const fat = measureText('%', 'lb', 'en-US')
  const cm = measureText('cm', 'lb', 'en-US')

  it('converts only kilograms, and survives the way back', () => {
    expect(lb.text(80)).toBe('176.37 lb')
    expect(lb.text(lb.parse('180.4')!)).toBe('180.4 lb')
    expect(lb.format(1000)).toBe('2204.62')
    expect(cm.text(90.25)).toBe('90.25 cm')
    expect(fat.text(18.5)).toBe('18.5%')
  })

  it('reads commas and refuses impossible values', () => {
    expect(kg.parse('80,5')).toBe(80.5)
    for (const text of ['0', '0.001', '2001', '-1', 'x', '']) expect(kg.parse(text)).toBeNull()
    expect(fat.parse('100')).toBe(100)
    expect(fat.parse('100.1')).toBeNull()
    expect(cm.parse('0')).toBe(0)
  })

  it('shows changes with a sign', () => {
    expect(kg.change(81.5, 80)).toBe('-1.5 kg')
    expect(kg.change(80, 80.4)).toBe('+0.4 kg')
    expect(kg.change(80, 80.001)).toBe('0 kg')
  })

  it('tells how far a goal is', () => {
    const at = (value: number | null, direction: 'increase' | 'decrease' | 'reach', target: number | null = 75) =>
      goalText({ goal: { direction, target }, latest: value === null ? null : { date: TODAY, value } }, kg)
    expect(at(80, 'decrease')).toBe('Goal: 75 kg · 5 kg to go')
    expect(at(74, 'decrease')).toBe('Goal: 75 kg · reached')
    expect(at(74, 'increase')).toBe('Goal: 75 kg · 1 kg to go')
    expect(at(76, 'increase')).toBe('Goal: 75 kg · reached')
    expect(at(74, 'reach')).toBe('Goal: 75 kg · 1 kg to go')
    expect(at(76, 'reach')).toBe('Goal: 75 kg · 1 kg to go')
    expect(at(75.001, 'reach')).toBe('Goal: 75 kg · reached')
    expect(at(null, 'reach')).toBe('Goal: 75 kg')
    expect(at(80, 'decrease', null)).toBe('Goal: go down')
    expect(goalText({ goal: null, latest: null }, kg)).toBeNull()
  })
})

describe('chart', () => {
  const kg = measureText('kg', 'kg', 'en-US')
  const entries = [
    { date: TODAY, value: 80 }, { date: TODAY, value: 82 }, { date: '2026-12-15', value: 83 }, { date: '2026-12-14', value: 84 },
  ]

  it('draws the last value of each day in the range, oldest first', () => {
    expect(chartPoints(entries, '30', TODAY).map((p) => p.value)).toEqual([83, 80])
    expect(chartPoints(entries, 'all', TODAY).map((p) => p.value)).toEqual([84, 83, 80])
    expect(chartPoints([], 'all', TODAY)).toEqual([])
  })

  it('keeps the goal line in view', () => {
    const points = chartPoints(entries, 'all', TODAY)
    const { yAxis, series } = measurementChart(points, 70, kg, { muted: '#888', border: '#ddd', background: '#fff' }) as unknown as {
      yAxis: { min: number; max: number }
      series: { data: unknown[]; markLine?: { data: unknown[]; label: { backgroundColor: string } } }[]
    }
    expect(yAxis.min).toBeLessThanOrEqual(70)
    expect(yAxis.max).toBeGreaterThanOrEqual(84)
    expect(series[0]!.markLine!.data).toEqual([{ yAxis: 70 }])
    expect(series[0]!.markLine!.label.backgroundColor).toBe('#fff')
    expect(series[0]!.data).toHaveLength(3)
  })

  it('has room around a single value, and escapes the unit in the tooltip', () => {
    const odd = measureText('<b>', 'kg', 'en-US')
    const { yAxis, series, tooltip } = measurementChart([{ date: TODAY, value: 0 }], null, odd, { muted: '#888', border: '#ddd', background: '#fff' }) as unknown as {
      yAxis: { min: number; max: number }
      series: { markLine?: unknown }[]
      tooltip: { formatter: (p: unknown) => string }
    }
    expect(yAxis.min).toBe(0)
    expect(yAxis.max).toBeGreaterThan(0)
    expect(series[0]!.markLine).toBeUndefined()
    expect(tooltip.formatter([{ dataIndex: 0 }])).toBe('0 &#60;b&#62;<br>Jan 13, 2027')
  })
})

type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  replies = {
    ...NO_STEPS,
    measurement_types: [weight, waist, wrist],
    measurement_list: [{ id: 9, date: '2027-01-12', value: 80, notes: 'After breakfast' }, { id: 8, date: '2027-01-05', value: 81.5, notes: '' }],
    weigh_in_last: { typeId: 1, latest: weight.latest },
    'plugin:notification|permission_state': { permissionState: 'granted' },
  }
  mockIPC((cmd, args) => {
    calls.push([cmd, structuredClone(args as Args)])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    // A copy, as each answer from Rust is a new object.
    return structuredClone(reply)
  })
})
enableAutoUnmount(afterEach)
afterEach(async () => {
  settleConfirm(false)
  await flushPromises()
  vi.useRealTimers()
  clearMocks()
})

const ran = (name: string) => calls.filter(([cmd]) => cmd === name).map(([, args]) => args)
const page = new DOMWrapper(document.body)

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.find('[aria-label=Loading]').exists() || w.html().length < 20).toBe(false))
  await flushPromises()
  const button = (text: string) => page.findAll('button, [role=menuitem], [role=radio]').find((b) => (b.attributes('aria-label') ?? b.text()) === text)!
  const click = async (text: string) => {
    await button(text).trigger('click')
    await flushPromises()
  }
  const menu = async (name: string, item: string) => {
    await button(`Actions for ${name}`).trigger('keydown', { key: 'Enter' })
    await vi.waitFor(() => expect(button(item)).toBeDefined())
    await click(item)
  }
  const field = (label: string) => {
    const id = page.findAll('label').find((l) => l.text() === label)!.attributes('for')
    return page.find<HTMLInputElement>(`[id="${id}"]`)
  }
  const submit = async () => {
    await page.find('[role=dialog] form').trigger('submit')
    await flushPromises()
  }
  const dialog = () => page.find('[role=dialog]')
  return { w, button, click, menu, field, submit, dialog }
}

describe('Body page', () => {
  it('lists the visible measurements with change and goal', async () => {
    const { w } = await open('/body')
    const rows = w.findAll('li').map((l) => l.text())
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain('-1.5 kg since Tue, Jan 5')
    expect(rows[0]).toContain('Goal: 75 kg · 5 kg to go')
    expect(rows[1]).toContain('Nothing logged')
    expect(w.find('li a').attributes('href')).toBe('/body/1')
  })

  it('logs a weight in pounds as kilograms and moves the reminders', async () => {
    Object.assign(useSettingsStore().settings, { weightUnit: 'lb', checkIn: true })
    const { click, field, submit, dialog } = await open('/body')
    await click('Log weight')
    await field('Weight (lb)').setValue('180')
    await field('Notes').setValue('Evening')
    await submit()
    const [added] = ran('measurement_add') as { typeId: number; input: { value: number } }[]
    expect(added).toMatchObject({ typeId: 1, input: { date: TODAY, notes: 'Evening' } })
    expect(added!.input.value).toBeCloseTo(81.6466, 3)
    expect(dialog().exists()).toBe(false)
    expect(ran('plugin:notification|batch')).toHaveLength(1)
  })

  it('keeps the form open when saving fails', async () => {
    replies.measurement_add = new Error('disk full')
    const { click, field, submit } = await open('/body')
    await click('Log Waist')
    await field('Waist (cm)').setValue('90')
    await submit()
    expect(ran('measurement_add')).toMatchObject([{ typeId: 6 }])
    expect(field('Waist (cm)').element.value).toBe('90')
  })

  it('turns the check-in on, also when notifications are refused', async () => {
    replies['plugin:notification|permission_state'] = { permissionState: 'denied' }
    const settings = useSettingsStore().settings
    const { w, click } = await open('/body')
    expect(w.text()).not.toContain('Days between check-ins')
    await w.find('#check-in').trigger('click')
    await vi.waitFor(() => expect(settings.checkIn).toBe(true))
    expect(settings.checkInStart).toBe(TODAY)
    await flushPromises()
    expect(w.text()).toContain('Next check-in: Tue, Jan 19')
    await click('A fixed day')
    expect(settings.checkInMode).toBe('fixed')
    expect(w.text()).toContain('A check-in is due')
  })

  it('shows an error and tries again', async () => {
    replies.measurement_types = new Error('disk full')
    const { w, click } = await open('/body')
    expect(w.text()).toContain('disk full')
    replies.measurement_types = [weight]
    await click('Try again')
    expect(w.text()).toContain('Weight')
  })
})

describe('one measurement', () => {
  it('shows the chart and entries, and changes one', async () => {
    const { w, menu, field, submit } = await open('/body/1')
    expect(w.find('[role=img]').attributes('aria-label')).toBe('Weight from 81.5 kg on Jan 5, 2027 to 80 kg on Jan 12, 2027')
    expect(w.text()).toContain('After breakfast')
    await menu('80 kg on Jan 12, 2027', 'Edit')
    expect(field('Weight (kg)').element.value).toBe('80')
    await field('Weight (kg)').setValue('79,5')
    await submit()
    expect(ran('measurement_update')).toEqual([{ id: 9, input: { date: '2027-01-12', value: 79.5, notes: 'After breakfast' } }])
    // The page reads the entries again.
    expect(ran('measurement_list')).toHaveLength(2)
  })

  it('deletes an entry only after a confirmation', async () => {
    const { menu } = await open('/body/1')
    await menu('80 kg on Jan 12, 2027', 'Delete')
    await vi.waitFor(() => expect(confirmState.open).toBe(true))
    expect(ran('measurement_delete')).toEqual([])
    settleConfirm(true)
    await flushPromises()
    expect(ran('measurement_delete')).toEqual([{ id: 9 }])
  })

  it('sets and removes a goal; "Reach" needs a target', async () => {
    replies.measurement_types = [waist]
    replies.measurement_list = []
    const { w, click, button, field, submit } = await open('/body/6')
    expect(w.text()).toContain('Nothing logged yet')
    await click('Set a goal')
    expect(button('Remove goal')).toBeUndefined()
    await click('Reach')
    expect(button('Save').attributes('disabled')).toBeDefined()
    await field('Target (cm)').setValue('85')
    replies.measurement_types = [{ ...waist, goal: { direction: 'reach', target: 85 } }]
    await submit()
    expect(ran('measurement_goal_set')).toEqual([{ id: 6, goal: { direction: 'reach', target: 85 }, today: TODAY }])
    expect(w.text()).toContain('Goal: 85 cm')
    await click('Edit goal')
    await click('Remove goal')
    expect(ran('measurement_goal_set').at(-1)).toEqual({ id: 6, goal: null, today: TODAY })
  })

  it('says when the measurement is gone', async () => {
    for (const path of ['/body/99', '/body/new']) {
      const { w } = await open(path)
      expect(w.text()).toContain('This measurement no longer exists.')
      w.unmount()
    }
  })
})

describe('Measurements page', () => {
  it('adds one, and keeps the unit of one in use', async () => {
    const { click, menu, field, submit } = await open('/body/measurements')
    await click('New measurement')
    await field('Name').setValue('Wingspan')
    await submit()
    expect(ran('measurement_type_save')).toEqual([{ id: null, name: 'Wingspan', unit: 'cm' }])
    await menu('Weight', 'Edit')
    expect(field('Unit').element.disabled).toBe(true)
    await click('Cancel')
    await menu('Wrist', 'Edit')
    expect(field('Unit').element.disabled).toBe(false)
  })

  it('hides, moves and deletes', async () => {
    const { click, menu, button } = await open('/body/measurements')
    await click('Show Waist')
    expect(ran('measurement_type_show')).toEqual([{ id: 6, visible: false }])
    await click('Move Waist up')
    expect(ran('measurement_type_reorder')).toEqual([{ ids: [6, 1, 16] }])
    expect(button('Move Weight up').attributes('disabled')).toBeDefined()
    await menu('Wrist', 'Delete')
    await vi.waitFor(() => expect(confirmState.open).toBe(true))
    settleConfirm(true)
    await flushPromises()
    expect(ran('measurement_type_delete')).toEqual([{ id: 16 }])
  })
})
