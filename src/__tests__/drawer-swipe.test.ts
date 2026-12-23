import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, useTemplateRef } from 'vue'
import { useDrawerSwipe } from '@/composables/useDrawerSwipe'

enableAutoUnmount(afterEach)

async function setup(direction: 'open' | 'close') {
  const swiped = vi.fn()
  window.innerWidth = 400
  const w = mount(
    defineComponent({
      setup: () => useDrawerSwipe(useTemplateRef<HTMLElement>('area'), direction, swiped),
      template: '<div ref="area"><p>Text</p><button>Button</button><input><canvas /><div id="row" style="overflow-x: auto"><span>Chip</span></div></div>',
    }),
    { attachTo: document.body },
  )
  // The listeners are set once the element is there.
  await nextTick()
  const touch = (selector: string, type: string, points: [number, number][]) =>
    w.find(selector).element.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { touches: points.map(([clientX, clientY]) => ({ clientX, clientY })) }))
  const swipe = (path: [number, number][], selector = 'p') => {
    swiped.mockClear()
    path.forEach((point, i) => touch(selector, i ? 'touchmove' : 'touchstart', [point]))
    touch(selector, 'touchend', [])
    return swiped.mock.calls.length
  }
  return { w, swipe, touch, swiped }
}

describe('swipe for the menu', () => {
  it('opens once with a swipe to the right from the left half', async () => {
    const { swipe } = await setup('open')
    expect(swipe([[60, 300], [90, 302], [140, 305], [200, 305]])).toBe(1)
    expect(swipe([[60, 300], [140, 300]], 'button')).toBe(1)
  })

  it('counts where the finger was lifted when no movement was reported', async () => {
    const { w, touch, swiped } = await setup('open')
    touch('p', 'touchstart', [[60, 300]])
    w.find('p').element.dispatchEvent(Object.assign(new Event('touchend', { bubbles: true }), { touches: [], changedTouches: [{ clientX: 200, clientY: 305 }] }))
    expect(swiped).toHaveBeenCalledTimes(1)
  })

  it('leaves the edge to Android, and the right half alone', async () => {
    const { swipe } = await setup('open')
    expect(swipe([[10, 300], [150, 300]])).toBe(0)
    expect(swipe([[250, 300], [390, 300]])).toBe(0)
  })

  it('does not mistake scrolling or a short or left swipe for it', async () => {
    const { swipe } = await setup('open')
    expect(swipe([[60, 300], [62, 340], [200, 345]])).toBe(0)
    expect(swipe([[60, 300], [110, 300]])).toBe(0)
    expect(swipe([[150, 300], [120, 300], [250, 300]])).toBe(0)
    expect(swipe([[60, 300], [130, 350]])).toBe(0)
  })

  it('leaves fields, charts and rows that scroll sideways alone', async () => {
    const { w, swipe } = await setup('open')
    expect(swipe([[60, 300], [150, 300]], 'input')).toBe(0)
    expect(swipe([[60, 300], [150, 300]], 'canvas')).toBe(0)
    const row = w.find('#row').element
    expect(swipe([[60, 300], [150, 300]], 'span')).toBe(1)
    Object.defineProperty(row, 'scrollWidth', { value: 600 })
    Object.defineProperty(row, 'clientWidth', { value: 300 })
    expect(swipe([[60, 300], [150, 300]], 'span')).toBe(0)
  })

  it('ignores two fingers', async () => {
    const { touch, swiped } = await setup('open')
    touch('p', 'touchstart', [[60, 300]])
    touch('p', 'touchmove', [[150, 300], [200, 300]])
    touch('p', 'touchmove', [[200, 300]])
    expect(swiped).not.toHaveBeenCalled()
  })

  it('closes with a swipe to the left from anywhere on the menu', async () => {
    const { swipe } = await setup('close')
    expect(swipe([[300, 300], [220, 300]])).toBe(1)
    expect(swipe([[100, 300], [200, 300]])).toBe(0)
  })
})
