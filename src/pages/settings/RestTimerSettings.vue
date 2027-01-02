<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { computed, onMounted, ref } from 'vue'
import RestDurationField from '@/components/forms/RestDurationField.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { reportError } from '@/services/errors'
import { runtimePlatform } from '@/services/native'
import { notificationsAllowed, remindersSupported } from '@/services/reminders'
import { useSettingsStore } from '@/stores/settings'

const store = useSettingsStore()
/** A computer can only play the sound, and does so in the background too. */
const android = runtimePlatform() === 'android'
const ALERTS = [
  { key: 'restVibrate', label: 'Vibrate', androidOnly: true },
  { key: 'restSound', label: 'Play a sound', androidOnly: false },
  { key: 'restNotify', label: 'Show a notification', androidOnly: true },
] as const
const alerts = ALERTS.filter((a) => android || !a.androidOnly)

/** The notification is on, but Android does not let the app show it. */
const blocked = computed(() => store.settings.restNotify && denied.value)
const denied = ref(false)
async function check() {
  if (!remindersSupported()) return
  try {
    denied.value = !(await notificationsAllowed())
  } catch (e) {
    reportError(e, 'Checking the notification permission failed')
  }
}
onMounted(check)
// Back from the phone's settings.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void check()
})
</script>

<template>
  <div class="space-y-6">
    <Card>
      <CardHeader>
        <CardTitle class="text-base">Rest between sets</CardTitle>
        <CardDescription>Used when a routine does not set its own rest.</CardDescription>
      </CardHeader>
      <CardContent class="space-y-5">
        <RestDurationField />
        <div class="flex items-center justify-between gap-4">
          <Label for="restAutoStart">Start when a set is marked done</Label>
          <Switch id="restAutoStart" v-model="store.settings.restAutoStart" />
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">When rest is over</CardTitle>
        <CardDescription v-if="android">The notification is what reaches you while Fitvora is in the background.</CardDescription>
      </CardHeader>
      <CardContent class="space-y-5">
        <div v-for="a in alerts" :key="a.key" class="flex items-center justify-between gap-4">
          <Label :for="a.key">{{ a.label }}</Label>
          <Switch :id="a.key" v-model="store.settings[a.key]" />
        </div>
        <p v-if="blocked" role="alert" class="text-destructive text-sm">
          Notifications are turned off for Fitvora, so rest ends silently in the background. Allow them in the phone's settings.
        </p>
      </CardContent>
    </Card>
  </div>
</template>
