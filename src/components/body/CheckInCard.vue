<script setup lang="ts">
import { computed, ref } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import CountField from '@/components/forms/CountField.vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useNativeAction } from '@/composables/useNativeAction'
import { CHECK_IN_DAYS, isCheckInDays, isTime } from '@/config/settings'
import { dueCheckIn, nextCheckIns } from '@/lib/checkIn'
import { dayToDate, localDay } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { allowNotifications, checkInBlocked, remindersSupported } from '@/services/reminders'
import { useBodyStore } from '@/stores/body'
import { useSettingsStore } from '@/stores/settings'

/** Settings of the weight check-in (PROJECT_SHEET D6). */
const MODES = [
  { value: 'last', label: 'Last weigh-in' },
  { value: 'fixed', label: 'A fixed day' },
] as const

const body = useBodyStore()
const prefs = useSettingsStore()
const { run } = useNativeAction()
const asking = ref(false)

async function setOn(on: boolean) {
  if (on) {
    asking.value = true
    // Without notifications the pop-up still works, so a refusal does not keep it off.
    if (remindersSupported()) await run('Asking for notifications', allowNotifications)
    asking.value = false
    prefs.settings.checkInStart ||= localDay()
  }
  prefs.settings.checkIn = on
}
function setTime(value: string | number) {
  if (isTime(value)) prefs.settings.checkInTime = value
}

const status = computed(() => {
  const last = body.weight?.latest?.date ?? null
  const today = localDay()
  if (dueCheckIn(prefs.settings, last, today)) return 'A check-in is due: log your weight.'
  const [next] = nextCheckIns(prefs.settings, prefs.settings.checkInTime, last, today, new Date(), 1)
  return next ? `Next check-in: ${formatDay(next)}` : ''
})
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle class="text-base">Weight check-in</CardTitle>
      <CardDescription>A notification, and a question when you open the app.</CardDescription>
    </CardHeader>
    <CardContent class="space-y-5">
      <div class="flex items-center justify-between gap-4">
        <Label for="check-in">Remind me to weigh in</Label>
        <Switch id="check-in" :model-value="prefs.settings.checkIn" :disabled="asking" @update:model-value="setOn" />
      </div>
      <template v-if="prefs.settings.checkIn">
        <CountField
          label="Days between check-ins"
          :min="CHECK_IN_DAYS.min"
          :max="CHECK_IN_DAYS.max"
          :model-value="prefs.settings.checkInDays"
          @update:model-value="(v) => isCheckInDays(v) && (prefs.settings.checkInDays = v)"
        />
        <div class="space-y-1.5">
          <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">Count the days from</p>
          <ChoiceGroup v-model="prefs.settings.checkInMode" label="Count the days from" :options="MODES" />
        </div>
        <div v-if="prefs.settings.checkInMode === 'fixed'" class="flex items-center justify-between gap-4">
          <Label for="check-in-start" class="shrink-0">First check-in</Label>
          <div class="w-44 [&_button]:h-11">
            <DatePicker
              id="check-in-start"
              :model-value="dayToDate(prefs.settings.checkInStart || localDay())"
              @update:model-value="(d) => d && (prefs.settings.checkInStart = localDay(d))"
            />
          </div>
        </div>
        <div class="flex items-center justify-between gap-4">
          <Label for="check-in-time">Time of the notification</Label>
          <Input id="check-in-time" type="time" class="h-11 w-36 shrink-0" required :model-value="prefs.settings.checkInTime" @update:model-value="setTime" />
        </div>
        <p class="text-sm" aria-live="polite">{{ status }}</p>
        <p v-if="checkInBlocked" role="alert" class="text-destructive text-sm">
          Notifications are turned off for Fitvora. You are still asked when you open the app; allow them in the phone's settings to be reminded.
        </p>
      </template>
    </CardContent>
  </Card>
</template>
