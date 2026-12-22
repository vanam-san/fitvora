import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/** A number kept in the route's query, so going back to the page restores it. Null when missing or out of range. */
export function useQueryNumber(name: string, { min, max }: { min: number; max: number }) {
  const route = useRoute()
  const router = useRouter()
  return computed<number | null>({
    get: () => {
      const raw = route.query[name]
      const value = typeof raw === 'string' && raw.trim() ? Number(raw) : Number.NaN
      return value >= min && value <= max ? value : null
    },
    set: (value) => void router.replace({ path: route.path, query: { ...route.query, [name]: value ?? undefined } }),
  })
}
