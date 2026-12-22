<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MeasureField from '@/components/body/MeasureField.vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useNativeAction } from '@/composables/useNativeAction'
import { GOAL_DIRECTIONS } from '@/lib/body'
import { useBodyStore } from '@/stores/body'
import type { GoalDirection, MeasurementGoal, MeasurementType } from '@/types/body'

/** Set, change or remove the goal of a measurement. */
const props = defineProps<{ type: MeasurementType }>()
const open = defineModel<boolean>('open', { required: true })
const store = useBodyStore()
const { busy, run } = useNativeAction()

const direction = ref<GoalDirection>('decrease')
const target = ref<number | null>(null)
watch(open, (now) => {
  if (!now) return
  direction.value = props.type.goal?.direction ?? 'decrease'
  target.value = props.type.goal?.target ?? null
})
const valid = computed(() => (target.value === null ? direction.value !== 'reach' : target.value > 0))

const set = (goal: MeasurementGoal | null) =>
  run('Saving the goal', async () => {
    await store.setGoal(props.type.id, goal)
    open.value = false
  })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>Goal for {{ type.name.toLowerCase() }}</DialogTitle>
        <DialogDescription>To go up or down, a target is optional.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="valid && set({ direction, target })">
        <ChoiceGroup v-model="direction" label="Direction" :options="GOAL_DIRECTIONS" />
        <MeasureField v-model="target" label="Target" :unit="type.unit" />
        <div class="flex justify-end gap-2">
          <Button v-if="type.goal" type="button" variant="outline" class="text-destructive mr-auto h-11" :disabled="busy" @click="set(null)">Remove goal</Button>
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || !valid">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
