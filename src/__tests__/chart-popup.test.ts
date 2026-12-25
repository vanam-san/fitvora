import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EChart from '@/components/charts/EChart.vue'
import type { ChartTheme } from '@/composables/useChartTheme'

const dispatchAction = vi.hoisted(() => vi.fn())
vi.mock('vue-echarts', () => ({ default: { template: '<canvas />', methods: { dispatchAction } } }))

const theme: ChartTheme = { dark: false, palette: [], text: '#000', muted: '#888', border: '#ddd', background: '#fff', primary: '#00f' }
const chart = () => mount(EChart, { attachTo: document.body, props: { option: {}, theme, label: 'Steps' } })
const closed = () => dispatchAction.mock.calls.some(([action]) => action.type === 'hideTip')

beforeEach(() => dispatchAction.mockClear())
enableAutoUnmount(afterEach)

describe('the popup of a chart', () => {
  it('cannot be in front of the navigation bar and dialogs', () => {
    expect(chart().classes()).toContain('isolate')
  })

  it('stays open for taps on its own chart, and closes for a tap elsewhere', async () => {
    const [first, second] = [chart(), chart()]
    await first.find('canvas').trigger('pointerdown')
    expect(closed()).toBe(false)
    await second.find('canvas').trigger('pointerdown')
    expect(closed()).toBe(true)
  })

  it('does not come back while a swipe on the chart scrolls the page', async () => {
    const w = chart()
    const canvas = w.find('canvas')
    const reached = vi.fn()
    canvas.element.addEventListener('touchmove', reached)
    await canvas.trigger('pointerdown')
    await canvas.trigger('touchmove')
    expect(reached).toHaveBeenCalledTimes(1)
    await canvas.trigger('pointercancel')
    expect(closed()).toBe(true)
    await canvas.trigger('touchmove')
    expect(reached).toHaveBeenCalledTimes(1)
    // The next touch is a new one.
    await canvas.trigger('pointerdown')
    await canvas.trigger('touchmove')
    expect(reached).toHaveBeenCalledTimes(2)
  })

  it('closes when something scrolls', async () => {
    const page = document.body.appendChild(document.createElement('main'))
    const w = chart()
    page.dispatchEvent(new Event('scroll'))
    expect(dispatchAction).not.toHaveBeenCalled()
    await w.find('canvas').trigger('pointerdown')
    page.dispatchEvent(new Event('scroll'))
    expect(closed()).toBe(true)
    page.remove()
  })
})
