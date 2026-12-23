import { useEventListener } from '@vueuse/core'
import type { MaybeRefOrGetter } from 'vue'

/** Android takes swipes that start this close to the edge for "Back". */
export const BACK_GESTURE_WIDTH = 32
/** An opening swipe starts in this part of the screen, from the left. */
const START_PART = 0.5
const DISTANCE = 60

/** Things that use sideways movement themselves. Charts show their values under the finger. */
const OWN_MOVEMENT = 'input, textarea, [contenteditable=true], [role=slider], canvas, [data-no-swipe]'

function movesSideways(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest(OWN_MOVEMENT)) return true
  for (let el: Element | null = target; el; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

/**
 * Calls `onSwipe` for one clearly sideways swipe with one finger on `target`. Opening swipes go
 * right and must start inside the left half, past Android's own edge gesture. Give the target the
 * class `touch-pan-y`: otherwise the WebView takes the movement for scrolling and passes on little of it.
 */
export function useDrawerSwipe(target: MaybeRefOrGetter<HTMLElement | null | undefined>, direction: 'open' | 'close', onSwipe: () => void): void {
  let start: { x: number; y: number } | null = null

  useEventListener(
    target,
    'touchstart',
    (e: TouchEvent) => {
      start = null
      const touch = e.touches[0]
      if (!touch || e.touches.length > 1) return
      if (direction === 'open') {
        if (touch.clientX < BACK_GESTURE_WIDTH || touch.clientX > window.innerWidth * START_PART) return
        if (movesSideways(e.target)) return
      }
      start = { x: touch.clientX, y: touch.clientY }
    },
    { passive: true },
  )
  function follow(touch: Touch | undefined) {
    if (!start || !touch) return
    const x = (touch.clientX - start.x) * (direction === 'open' ? 1 : -1)
    const y = Math.abs(touch.clientY - start.y)
    // The first clear movement decides: this one scrolls the page, or goes the other way.
    if ((y > 16 && y > x) || x < -16) start = null
    else if (x >= DISTANCE && x > y * 2) {
      start = null
      onSwipe()
    }
  }

  useEventListener(
    target,
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) start = null
      follow(e.touches[0])
    },
    { passive: true },
  )
  // A quick swipe can end before its last movement is reported.
  useEventListener(
    target,
    'touchend',
    (e: TouchEvent) => {
      follow(e.changedTouches?.[0])
      start = null
    },
    { passive: true },
  )
  useEventListener(target, 'touchcancel', () => (start = null), { passive: true })
}
