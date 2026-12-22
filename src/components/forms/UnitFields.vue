<script setup lang="ts">
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import { formatDistance, formatWeight } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

const store = useSettingsStore()
const weights = [
  { value: 'kg', label: 'Kilograms' },
  { value: 'lb', label: 'Pounds' },
] as const
const distances = [
  { value: 'km', label: 'Kilometres' },
  { value: 'mi', label: 'Miles' },
] as const
</script>

<template>
  <div class="space-y-5">
    <div class="space-y-2">
      <p class="text-sm font-medium" aria-hidden="true">Weight</p>
      <ChoiceGroup v-model="store.settings.weightUnit" label="Weight" :options="weights" />
    </div>
    <div class="space-y-2">
      <p class="text-sm font-medium" aria-hidden="true">Distance</p>
      <ChoiceGroup v-model="store.settings.distanceUnit" label="Distance" :options="distances" />
    </div>
    <p class="text-muted-foreground text-sm" aria-live="polite">
      Example: a {{ formatWeight(60, store.settings.weightUnit, store.locale) }} lift and a
      {{ formatDistance(5000, store.settings.distanceUnit, store.locale) }} run.
    </p>
  </div>
</template>
