import { useEventListener } from '@vueuse/core'
import { onMounted, watch } from 'vue'
import { syncCheckInReminders, syncPlanReminders } from '@/services/reminders'
import { useSettingsStore } from '@/stores/settings'

/** Refresh the reminders when the app opens or returns, and when their settings change. */
export function useReminderSync(): void {
  const store = useSettingsStore()
  const syncAll = () => {
    void syncPlanReminders()
    void syncCheckInReminders()
  }
  onMounted(syncAll)
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') syncAll()
  })
  watch(() => [store.settings.planReminder, store.settings.planReminderTime], syncPlanReminders)
  watch(() => {
    const { checkIn, checkInDays, checkInMode, checkInStart, checkInTime } = store.settings
    return [checkIn, checkInDays, checkInMode, checkInStart, checkInTime]
  }, syncCheckInReminders)
}
