import { useEventListener } from '@vueuse/core'
import { onMounted } from 'vue'
import { useWorkoutStore } from '@/stores/workout'

/** Pick up the workout in progress and its rest timer when the app opens, on any page. */
export function useWorkoutSession(): void {
  const store = useWorkoutStore()
  onMounted(store.load)
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') store.onReturn()
  })
}
