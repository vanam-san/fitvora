import { ref } from 'vue'
import { isTauri } from '@/composables/usePlatform'
import { errorMessage } from '@/services/db'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Loading state for data from SQLite. Reloading keeps showing what is already there. */
export function useLoader(fetch: () => Promise<void>) {
  const status = ref<LoadStatus>('idle')
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    if (!isTauri()) return
    if (status.value !== 'ready') status.value = 'loading'
    try {
      await fetch()
      error.value = null
      status.value = 'ready'
    } catch (e) {
      error.value = errorMessage(e)
      status.value = 'error'
    }
  }

  return { status, error, load }
}
