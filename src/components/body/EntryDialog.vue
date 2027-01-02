<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import MeasureField from '@/components/body/MeasureField.vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useNativeAction } from '@/composables/useNativeAction'
import { dayToDate, localDay } from '@/lib/dates'
import { useBodyStore } from '@/stores/body'
import type { Measurement, MeasurementType } from '@/types/body'

/** Log a value of a measurement, or change one that was logged. */
const props = defineProps<{ type: MeasurementType | null; entry?: Measurement | null }>()
const open = defineModel<boolean>('open', { required: true })
const store = useBodyStore()
const { busy, run } = useNativeAction()
const id = useId()

const value = ref<number | null>(null)
const day = ref(localDay())
const notes = ref('')
watch(open, (now) => {
  if (!now) return
  value.value = props.entry?.value ?? null
  day.value = props.entry?.date ?? localDay()
  notes.value = props.entry?.notes ?? ''
})
const future = computed(() => day.value > localDay())

const save = () =>
  run('Saving the entry', async () => {
    if (!props.type || value.value === null || future.value) return
    const input = { date: day.value, value: value.value, notes: notes.value }
    if (props.entry) await store.updateEntry(props.entry.id, input)
    else await store.addEntry(props.type.id, input)
    open.value = false
  })
</script>

<template>
  <Dialog v-model:open="open">
    <!-- A tap beside the form must not throw away what was typed. -->
    <DialogContent v-if="type" class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>{{ entry ? 'Edit entry' : `Log ${type.name.toLowerCase()}` }}</DialogTitle>
        <DialogDescription>{{ entry ? type.name : 'Kept on this device only.' }}</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="save">
        <MeasureField v-model="value" :label="type.name" :unit="type.unit" />
        <div class="space-y-1.5 [&_button]:h-11">
          <Label :for="`${id}-day`">Date</Label>
          <DatePicker :id="`${id}-day`" :invalid="future" :model-value="dayToDate(day)" @update:model-value="(d) => d && (day = localDay(d))" />
          <p v-if="future" role="alert" class="text-destructive text-sm">Choose today or an earlier day.</p>
        </div>
        <div class="space-y-1.5">
          <Label :for="`${id}-notes`">Notes</Label>
          <Input :id="`${id}-notes`" v-model="notes" class="h-11" maxlength="500" placeholder="Optional" />
        </div>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || value === null || future">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
