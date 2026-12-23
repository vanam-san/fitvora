import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { db } from '@/services/db'
import type { Profile } from '@/types/profile'

export const NO_PROFILE: Profile = { heightCm: null, sex: null, bornOn: null, activity: null, aim: 'maintain' }

/** What BMI and the calorie estimate need besides the weight. */
export const useProfileStore = defineStore('profile', () => {
  const profile = ref<Profile>({ ...NO_PROFILE })
  const { status, error, load } = useLoader(async () => {
    profile.value = await db.profileGet()
  })

  /** Shown at once; when it cannot be saved the stored one comes back. */
  async function save(change: Partial<Profile>): Promise<void> {
    profile.value = { ...profile.value, ...change }
    try {
      await db.profileSet(profile.value)
    } catch (e) {
      await load()
      throw e
    }
  }

  return { profile, status, error, load, save }
})
