import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/** One of some options kept in the route's query, like `useQueryNumber`; `fallback` when none is chosen. */
export function useQueryChoice<T extends string, F extends T | null>(name: string, options: readonly { value: T }[], fallback: MaybeRefOrGetter<F>) {
  const route = useRoute()
  const router = useRouter()
  return computed<T | F, T>({
    get: () => options.find((o) => o.value === route.query[name])?.value ?? toValue(fallback),
    set: (value) => void router.replace({ path: route.path, query: { ...route.query, [name]: value } }),
  })
}
