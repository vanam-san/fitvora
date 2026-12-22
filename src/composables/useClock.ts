import { useIntervalFn } from '@vueuse/core'
import { ref } from 'vue'

/** The current time in milliseconds, refreshed every `interval` while the component is shown. */
export function useClock(interval = 1000) {
  const now = ref(Date.now())
  useIntervalFn(() => (now.value = Date.now()), interval)
  return now
}
