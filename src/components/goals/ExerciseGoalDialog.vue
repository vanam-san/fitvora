<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import SetField from '@/components/workout/SetField.vue'
import { useNativeAction } from '@/composables/useNativeAction'
import { METRIC_LABEL, goalMetrics, metricText } from '@/lib/progress'
import { useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import type { ExerciseGoalMetric } from '@/types/insights'
import type { Exercise } from '@/types/training'

/** Set, change or remove a goal of an exercise. */
const props = defineProps<{ exercise: Exercise; metric?: ExerciseGoalMetric }>()
const open = defineModel<boolean>('open', { required: true })
const store = useGoalsStore()
const prefs = useSettingsStore()
const { busy, run } = useNativeAction()
const id = useId()

const metrics = computed(() => goalMetrics(props.exercise.exerciseType))
const chosen = ref<ExerciseGoalMetric>('weight')
const target = ref<number | null>(null)
const current = computed(() => store.exercises.find((g) => g.exerciseId === props.exercise.id && g.metric === chosen.value))
const text = computed(() => metricText(chosen.value, prefs.settings))
const label = computed(() => `${METRIC_LABEL[chosen.value]} (${text.value.unit})`)

const choose = (next: ExerciseGoalMetric) => {
  chosen.value = next
  target.value = current.value?.target ?? null
}
watch(open, (now) => now && choose(props.metric ?? metrics.value[0]!), { immediate: true })

const set = (value: number | null) =>
  run('Saving the goal', async () => {
    await store.setExercise(props.exercise.id, chosen.value, value)
    open.value = false
  })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>Goal for {{ exercise.name }}</DialogTitle>
        <DialogDescription>Your best result counts towards it.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="target && set(target)">
        <div v-if="metrics.length > 1" class="space-y-1.5">
          <Label :for="`${id}-metric`" class="text-muted-foreground text-xs">Goal for</Label>
          <Select :model-value="chosen" @update:model-value="(v) => choose(v as ExerciseGoalMetric)">
            <SelectTrigger :id="`${id}-metric`" class="w-full data-[size=default]:h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="m in metrics" :key="m" :value="m" class="min-h-11">{{ METRIC_LABEL[m] }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="space-y-1.5">
          <Label :for="`${id}-target`" class="text-muted-foreground text-xs">{{ label }}</Label>
          <SetField :id="`${id}-target`" :key="chosen" v-model="target" :label="label" :format="text.format" :parse="text.parse" :inputmode="chosen === 'reps' || chosen === 'time' ? 'numeric' : 'decimal'" placeholder="–" />
        </div>
        <div class="flex justify-end gap-2">
          <Button v-if="current" type="button" variant="outline" class="text-destructive mr-auto h-11" :disabled="busy" @click="set(null)">Remove goal</Button>
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || !target">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
