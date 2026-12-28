<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import CountField from '@/components/forms/CountField.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { useNativeAction } from '@/composables/useNativeAction'
import { NUTRIENTS, parseNutrient } from '@/lib/nutrition'
import { formatPlain } from '@/lib/units'
import { NO_TARGETS, useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import type { Targets } from '@/types/insights'

/** The goals for each week and each day. An empty field is no goal. */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const store = useGoalsStore()
const prefs = useSettingsStore()
const { busy, run } = useNativeAction()
const id = useId()

const form = ref<Targets>({ ...NO_TARGETS })
watch(open, (now) => now && (form.value = { ...store.targets }))

/** Less than 1 is no goal that can be kept. */
const parse = (text: string, max: number) => {
  const value = parseNutrient(text, max)
  return value !== null && value >= 1 ? value : null
}
const save = () =>
  run('Saving the goals', async () => {
    await store.setTargets({ ...form.value })
    open.value = false
    emit('saved')
  })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>Weekly and daily goals</DialogTitle>
        <DialogDescription>Leave a field empty for no goal.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="save">
        <CountField v-model="form.workoutsPerWeek" label="Workouts per week" :min="1" :max="14" :start="3" optional placeholder="–" />
        <CountField v-model="form.stepsPerDay" label="Steps each day" :min="100" :max="100000" :step="500" :start="8000" optional placeholder="–" />
        <fieldset>
          <legend class="mb-2 text-sm font-medium">Food each day</legend>
          <div class="grid grid-cols-2 gap-3">
            <div v-for="n in NUTRIENTS" :key="n.key" class="min-w-0 space-y-1.5 first:col-span-2">
              <Label :for="`${id}-${n.key}`" class="text-muted-foreground text-xs">{{ n.label }} ({{ n.unit }})</Label>
              <SetField :id="`${id}-${n.key}`" v-model="form[n.key]" :label="`${n.label} (${n.unit})`" :format="(v) => formatPlain(v, prefs.locale)" :parse="(t) => parse(t, n.max)" inputmode="decimal" placeholder="–" />
            </div>
          </div>
        </fieldset>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
