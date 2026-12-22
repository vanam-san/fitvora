import { defineStore } from 'pinia'
import { ref } from 'vue'
import { SETUP_STORAGE_KEY } from '@/config/settings'
import { appStorage, flushStorage } from '@/services/storage'

/** Whether first-run setup still has to be shown. */
export const useSetupStore = defineStore('setup', () => {
  const done = ref(appStorage.getItem(SETUP_STORAGE_KEY) !== null)

  function finish() {
    appStorage.setItem(SETUP_STORAGE_KEY, new Date().toISOString())
    done.value = true
    void flushStorage()
  }

  return { done, finish }
})
