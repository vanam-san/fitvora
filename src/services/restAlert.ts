import { invoke } from '@tauri-apps/api/core'
import { Schedule } from '@tauri-apps/plugin-notification'
import type { AppSettings } from '@/config/settings'
import { runtimePlatform } from '@/services/native'
import { allowNotifications, notificationsAllowed } from '@/services/reminders'

/**
 * How the end of a rest is announced: a scheduled notification while the app is in the
 * background, vibration and a tone while it is open.
 */

/** Outside the ids of the training reminders, which start at 1,000,000. */
const REST_ID = 1

export type RestAlertSettings = Pick<AppSettings, 'restVibrate' | 'restSound' | 'restNotify'>

const CHOICES = [true, false].flatMap((sound) => [true, false].map((vibrate) => ({ sound, vibrate })))
const channelId = (sound: boolean, vibrate: boolean) => `rest${sound ? '-sound' : ''}${vibrate ? '-vibrate' : ''}`

const onAndroid = () => runtimePlatform() === 'android'

let readyChannel = ''
let asked = false

/**
 * Android fixes the sound and vibration of a channel when it is created, so each choice has its
 * own. Only the one in use is kept: people see a single "Rest timer" entry.
 */
async function useChannel(sound: boolean, vibrate: boolean): Promise<string> {
  const id = channelId(sound, vibrate)
  if (id === readyChannel) return id
  try {
    await invoke('plugin:notification|create_channel', {
      id,
      name: 'Rest timer',
      description: 'When the rest between sets is over',
      // High shows it on top of other apps; low makes no sound and does not vibrate.
      importance: sound || vibrate ? 4 : 2,
      visibility: 1,
      vibration: vibrate,
      // A channel without a sound file gets the phone's own notification sound.
      ...(sound ? {} : { sound: 'rest_silent' }),
    })
    for (const c of CHOICES) {
      const other = channelId(c.sound, c.vibrate)
      if (other !== id) await invoke('plugin:notification|delete_channel', { id: other })
    }
  } catch {
    // Android 7 has no channels; the notification is shown without one.
  }
  readyChannel = id
  return id
}

/** Ask for permission once per run of the app; later rests only check. */
async function allowed(): Promise<boolean> {
  if (asked) return notificationsAllowed()
  asked = true
  return allowNotifications()
}

/** Set the notification for the end of the rest, replacing the one before. */
export async function scheduleRestAlert(endsAt: number, body: string, settings: RestAlertSettings): Promise<void> {
  if (!onAndroid()) return
  if (!settings.restNotify || !(await allowed())) return cancelRestAlert()
  const channel = await useChannel(settings.restSound, settings.restVibrate)
  // Permission can take longer than the rest.
  if (endsAt <= Date.now()) return
  // `show` goes straight to the plugin's Android code and is not stored there, so a restart does
  // not bring back a rest that is long over.
  await invoke('plugin:notification|show', {
    id: REST_ID,
    title: 'Rest is over',
    body,
    channelId: channel,
    autoCancel: true,
    schedule: Schedule.at(new Date(endsAt), false, true),
  })
}

/** Remove the notification, whether it is still to come or already shown. */
export async function cancelRestAlert(): Promise<void> {
  if (onAndroid()) await invoke('plugin:notification|cancel', { notifications: [REST_ID] })
}

let audio: AudioContext | undefined

/** Browsers allow sound only after a tap: call this from one. */
export function prepareRestSound(): void {
  if (typeof AudioContext === 'undefined') return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume().catch(() => {})
}

/** Vibrate and play two short tones, as chosen in the settings. */
export function playRestAlert(settings: RestAlertSettings): void {
  if (settings.restVibrate) navigator.vibrate?.([300, 150, 300])
  if (!settings.restSound) return
  prepareRestSound()
  if (!audio) return
  for (const start of [0, 0.35]) {
    const at = audio.currentTime + start
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0.4, at)
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.3)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.3)
  }
}

/** For tests: forget the channel and that permission was asked. */
export function __resetRestAlertForTests(): void {
  readyChannel = ''
  asked = false
}
