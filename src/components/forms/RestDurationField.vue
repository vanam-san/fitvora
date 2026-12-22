<script setup lang="ts">
import { Label } from '@/components/ui/label'
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'
import { REST_SECONDS, isRestSeconds } from '@/config/settings'
import { useSettingsStore } from '@/stores/settings'
import { formatDuration } from '@/utils/time'

const store = useSettingsStore()

// Clearing the field reports no value; keep the last valid one.
function update(value: number | undefined) {
  if (isRestSeconds(value)) store.settings.restSeconds = value
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <div>
      <Label for="rest-seconds">Default rest (seconds)</Label>
      <p class="text-muted-foreground text-sm" aria-live="polite">{{ formatDuration(store.settings.restSeconds) }}</p>
    </div>
    <NumberField
      id="rest-seconds"
      :model-value="store.settings.restSeconds"
      :min="REST_SECONDS.min"
      :max="REST_SECONDS.max"
      :step="REST_SECONDS.step"
      class="w-40 shrink-0"
      @update:model-value="update"
    >
      <NumberFieldContent>
        <NumberFieldDecrement aria-label="Less rest" />
        <NumberFieldInput class="h-11" />
        <NumberFieldIncrement aria-label="More rest" />
      </NumberFieldContent>
    </NumberField>
  </div>
</template>
