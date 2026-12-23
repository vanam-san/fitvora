import { computed } from 'vue'
import { localDay } from '@/lib/dates'
import { estimateEnergy } from '@/lib/energy'
import { useBodyStore } from '@/stores/body'
import { useProfileStore } from '@/stores/profile'

/** BMI and calories from the profile and the last weigh-in; both stores have to be loaded. */
export function useEnergy() {
  const body = useBodyStore()
  const profile = useProfileStore()
  const kg = computed(() => body.weight?.latest?.value ?? null)
  return { kg, result: computed(() => estimateEnergy(profile.profile, kg.value, localDay())) }
}
