import { computed, onMounted, type Ref } from 'vue'
import { localDay } from '@/lib/dates'
import { ADULT_AGE, CM_PER_INCH, ageOn } from '@/lib/energy'
import { useBodyStore } from '@/stores/body'
import { useProfileStore } from '@/stores/profile'

/** What the app already knows about someone's body, to fill in calculators. All null in a plain browser. */
export function useKnownBody() {
  const body = useBodyStore()
  const profile = useProfileStore()
  onMounted(() => Promise.all([body.load(), profile.load()]))

  const age = computed(() => (profile.profile.bornOn ? ageOn(profile.profile.bornOn, localDay()) : null))
  const centimetres = (key: string) =>
    computed(() => {
      const type = body.types.find((t) => t.key === key)
      if (!type?.latest) return null
      return type.unit === 'cm' ? type.latest.value : type.unit === 'in' ? type.latest.value * CM_PER_INCH : null
    })

  return {
    profile: computed(() => profile.profile),
    kg: computed(() => body.weight?.latest?.value ?? null),
    age,
    /** The estimates are for adults, so they are not shown when the profile says otherwise. */
    minor: computed(() => age.value !== null && age.value < ADULT_AGE),
    centimetres,
  }
}

/** What is typed, or else what is known. Typing never changes what is known. */
export const orKnown = (typed: Ref<number | null>, known: () => number | null) =>
  computed({ get: () => typed.value ?? known(), set: (value) => (typed.value = value) })
