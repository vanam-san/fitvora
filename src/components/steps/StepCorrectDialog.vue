<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { useNativeAction } from '@/composables/useNativeAction'
import { dayToDate, localDay } from '@/lib/dates'
import { useStepsStore } from '@/stores/steps'

/** Enter or correct the steps of a day. */
const MAX_STEPS = 200_000
const props = defineProps<{ start: string }>()
const open = defineModel<boolean>('open', { required: true })
const store = useStepsStore()
const { busy, run } = useNativeAction()
const id = useId()

const day = ref('')
const steps = ref<number | null>(null)
const stored = computed(() => store.days.find((d) => d.date === day.value))
watch(open, (now) => now && (day.value = props.start))
watch([open, day], () => (steps.value = stored.value?.steps ?? null))

const parse = (text: string) => (/^\d+$/.test(text.trim()) && Number(text) <= MAX_STEPS ? Number(text) : null)
const save = (value: number | null) =>
  run('Saving the steps', async () => {
    await store.correct(day.value, value)
    open.value = false
  })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>Steps of a day</DialogTitle>
        <DialogDescription>Enter the total for the day. Steps counted later that day are added to it.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="steps !== null && save(steps)">
        <div class="space-y-1.5 [&_button]:h-11">
          <Label :for="`${id}-day`">Date</Label>
          <DatePicker :id="`${id}-day`" :max="new Date()" :model-value="day ? dayToDate(day) : undefined" @update:model-value="(d) => d && (day = localDay(d))" />
        </div>
        <div class="space-y-1.5">
          <Label :for="`${id}-steps`">Steps</Label>
          <SetField :id="`${id}-steps`" v-model="steps" label="Steps" :format="String" :parse="parse" inputmode="numeric" placeholder="–" />
        </div>
        <div class="flex flex-wrap justify-end gap-2">
          <Button v-if="stored?.corrected" type="button" variant="ghost" class="mr-auto h-11" :disabled="busy" @click="save(null)">Use the counted steps</Button>
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || steps === null">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
