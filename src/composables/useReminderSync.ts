import { useEventListener } from '@vueuse/core'
import { onMounted, watch } from 'vue'
import { syncPlanReminders } from '@/services/reminders'
import { useSettingsStore } from '@/stores/settings'

/** Refresh the reminders when the app opens or returns, and when their settings change. */
export function useReminderSync(): void {
  const store = useSettingsStore()
  onMounted(syncPlanReminders)
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncPlanReminders()
  })
  watch(() => [store.settings.planReminder, store.settings.planReminderTime], syncPlanReminders)
}
