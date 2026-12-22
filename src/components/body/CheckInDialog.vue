<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import MeasureField from '@/components/body/MeasureField.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { hasOpenOverlay } from '@/composables/useBackDismiss'
import { useMeasureText } from '@/composables/useMeasureText'
import { useNativeAction } from '@/composables/useNativeAction'
import { CHECK_IN_LATER_KEY } from '@/config/settings'
import { dueCheckIn } from '@/lib/checkIn'
import { dayToDate, localDay } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { db } from '@/services/db'
import { reportError } from '@/services/errors'
import { appStorage } from '@/services/storage'
import { useBodyStore } from '@/stores/body'
import { useSettingsStore } from '@/stores/settings'
import { useWorkoutStore } from '@/stores/workout'
import type { WeighIn } from '@/types/body'

/** Asks for the body weight when a check-in is due, on opening the app or returning to it. */
const prefs = useSettingsStore()
const workout = useWorkoutStore()
const body = useBodyStore()
const measure = useMeasureText()
const { busy, run } = useNativeAction()

const weighIn = ref<WeighIn | null>(null)
const value = ref<number | null>(null)
const open = computed(() => weighIn.value !== null)

/** Not during a workout, over another dialog, or again on a day it was put off. */
const mayAsk = () =>
  prefs.settings.checkIn &&
  !open.value &&
  // Until it is loaded, a workout may be going on.
  (workout.status === 'ready' || workout.status === 'error') &&
  !workout.active &&
  appStorage.getItem(CHECK_IN_LATER_KEY) !== localDay() &&
  !hasOpenOverlay()

async function check() {
  if (!mayAsk()) return
  try {
    const found = await db.weighInLast()
    if (!dueCheckIn(prefs.settings, found.latest?.date ?? null, localDay()) || !mayAsk()) return
    value.value = null
    weighIn.value = found
  } catch (e) {
    reportError(e, 'Checking the weight check-in failed')
  }
}
watch(() => [workout.status, workout.active], check, { immediate: true })
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void check()
})

function later() {
  appStorage.setItem(CHECK_IN_LATER_KEY, localDay())
  weighIn.value = null
}

const last = computed(() => {
  const latest = weighIn.value?.latest
  return latest ? `Last time: ${measure('kg').text(latest.value)} on ${formatDay(dayToDate(latest.date))}.` : 'Your first weigh-in.'
})

const save = () =>
  run('Saving your weight', async () => {
    if (!weighIn.value || value.value === null) return
    await body.addEntry(weighIn.value.typeId, { date: localDay(), value: value.value, notes: '' })
    weighIn.value = null
    toast.success('Weight logged')
  })
</script>

<template>
  <Dialog :open="open" @update:open="(now) => !now && later()">
    <DialogContent class="p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>Time to weigh in</DialogTitle>
        <DialogDescription>{{ last }}</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="save">
        <MeasureField v-model="value" label="Weight today" unit="kg" />
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" :disabled="busy" @click="later">Later</Button>
          <Button type="submit" class="h-11" :disabled="busy || value === null">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
