<script setup lang="ts">
import { useId } from 'vue'
import { Label } from '@/components/ui/label'
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'

/** A labelled whole number with minus and plus buttons. Null means empty, if `optional`. */
const props = defineProps<{
  label: string
  min: number
  max: number
  step?: number
  optional?: boolean
  placeholder?: string
  hint?: string
  /** Value an empty field gets from the first tap on minus or plus. */
  start?: number
}>()
const model = defineModel<number | null>({ required: true })
const id = useId()

// Clearing a required field reports no value; keep the last valid one.
function update(value: number | undefined) {
  if (value !== undefined && Number.isInteger(value)) model.value = value
  else if (props.optional) model.value = null
}
</script>

<template>
  <div class="min-w-0 space-y-1.5">
    <Label :for="id" class="text-muted-foreground text-xs">{{ label }}</Label>
    <NumberField
      :id="id"
      :model-value="model ?? undefined"
      :min="min"
      :max="max"
      :step="step ?? 1"
      :step-snapping="false"
      :starting-value="start"
      @update:model-value="update"
    >
      <NumberFieldContent>
        <NumberFieldDecrement :aria-label="`Decrease ${label.toLowerCase()}`" />
        <NumberFieldInput class="h-11" :placeholder="placeholder" />
        <NumberFieldIncrement :aria-label="`Increase ${label.toLowerCase()}`" />
      </NumberFieldContent>
    </NumberField>
    <p v-if="hint" class="text-muted-foreground text-xs">{{ hint }}</p>
  </div>
</template>
