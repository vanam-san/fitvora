import { invoke } from '@tauri-apps/api/core'
import { requestPermission, Schedule, type Options } from '@tauri-apps/plugin-notification'
import { ref } from 'vue'
import { dayToDate, localDay } from '@/lib/dates'
import { db } from '@/services/db'
import { reportError } from '@/services/errors'
import { runtimePlatform } from '@/services/native'
import { useSettingsStore } from '@/stores/settings'
import type { PlanDate } from '@/types/training'

/**
 * Training-day reminders. Android gets one notification for each training day of the next
 * weeks, because a weekly alarm could not leave out a skipped day. They are replaced
 * whenever the app opens or the plan changes. The plugin uses inexact alarms (the app has no
 * exact-alarm permission) and sets them again after the phone restarts (PROJECT_SHEET D7).
 */
export const REMINDER_DAYS = 28

/** Ids of plan reminders: this number plus the days since 1970. Other notifications stay outside. */
const FIRST_ID = 1_000_000

/** The plugin's own copy of a notification, which it needs to set it again after a restart. */
type StoredOptions = Options & { sourceJson: string }

/** The reminder is on, but Android does not let the app show notifications. */
export const remindersBlocked = ref(false)

export const remindersSupported = () => runtimePlatform() === 'android'

export function reminderId(day: string): number {
  return FIRST_ID + Date.parse(`${day}T00:00:00Z`) / 86_400_000
}

export function buildReminders(dates: PlanDate[], time: string, now = new Date()): StoredOptions[] {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return dates.flatMap((d) => {
    if (d.routineId === null) return []
    const at = dayToDate(d.date)
    at.setHours(hours, minutes)
    if (at <= now) return []
    const reminder: Options = {
      id: reminderId(d.date),
      title: 'Training day',
      body: d.routineName ?? '',
      autoCancel: true,
      schedule: Schedule.at(at, false, true),
    }
    // Plugin 2.8.1 stores `sourceJson` but never fills it in; without it the stored reminder is
    // "null", and a restart loses it.
    return [{ ...reminder, sourceJson: JSON.stringify(reminder) }]
  })
}

async function notificationsAllowed(): Promise<boolean> {
  // Asks Android each time: the plugin's own check keeps the answer from when the page loaded.
  const { permissionState } = await invoke<{ permissionState: string }>('plugin:notification|permission_state')
  return permissionState === 'granted'
}

/** Ask for permission to show notifications; true when it is granted. */
export async function allowNotifications(): Promise<boolean> {
  return (await notificationsAllowed()) || (await requestPermission()) === 'granted'
}

async function replaceReminders(): Promise<void> {
  const { planReminder, planReminderTime } = useSettingsStore().settings
  const allowed = planReminder && (await notificationsAllowed())
  remindersBlocked.value = planReminder && !allowed
  const today = localDay()
  const next = allowed ? buildReminders(await db.planDates(today, REMINDER_DAYS), planReminderTime) : []
  // Every day a reminder can be set for, and a day more in case the time zone changed. This
  // also clears today's notification once the app is open.
  const ids = Array.from({ length: REMINDER_DAYS + 1 }, (_, i) => reminderId(today) + i)
  await invoke('plugin:notification|cancel', { notifications: ids })
  // `batch` also stores them, which is what brings them back after a restart.
  if (next.length) await invoke('plugin:notification|batch', { notifications: next })
}

let queue: Promise<void> = Promise.resolve()

/** Bring the scheduled reminders in line with the plan and the settings, one run at a time. */
export function syncPlanReminders(): Promise<void> {
  if (!remindersSupported()) return Promise.resolve()
  queue = queue.then(replaceReminders).catch((e) => reportError(e, 'Setting training reminders failed'))
  return queue
}
