import { useEventListener } from '@vueuse/core'
import { onBeforeUnmount, onMounted } from 'vue'
import { useStepsStore } from '@/stores/steps'

const LIVE_MS = 5000

/** Take over counted steps when the app opens or comes back; every few seconds with `live`. */
export function useStepSession({ live = false } = {}): void {
  const store = useStepsStore()
  const visible = () => document.visibilityState === 'visible'
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    void store.sync()
    if (live) timer = setInterval(() => visible() && store.counter.on && void store.sync(), LIVE_MS)
  })
  onBeforeUnmount(() => clearInterval(timer))
  useEventListener(document, 'visibilitychange', () => visible() && void store.sync())
}
