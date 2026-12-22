<script setup lang="ts">
import { computed, useId } from 'vue'
import WeightField from '@/components/forms/WeightField.vue'
import LoadCard from '@/components/tools/LoadCard.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { isBarWeight } from '@/config/settings'
import { useBarbell } from '@/composables/useBarbell'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { PLATE_SIZES } from '@/lib/plates'
import { displayWeight, formatPlain, parseDecimal } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

const prefs = useSettingsStore()
const { unit, bar, plates, loads } = useBarbell()
const weight = useQueryNumber('weight', { min: 0, max: 6000 })
const barId = useId()

const plain = (value: number) => formatPlain(value, prefs.locale)
const target = computed(() => (weight.value ? displayWeight(weight.value, unit.value) : null))
const found = computed(() => (target.value === null ? null : loads(target.value)))
const exact = computed(() => found.value?.below?.total === target.value)

// An emptied field keeps the last bar weight.
const barWeight = computed({
  get: () => bar.value,
  set: (value: number | null) => {
    if (value !== null) prefs.settings.bar[unit.value] = value
  },
})
function parseBar(text: string) {
  const value = parseDecimal(text)
  return isBarWeight(value) ? Math.round(value * 100) / 100 : null
}
function toggle(size: number) {
  const on = plates.value.includes(size)
  prefs.settings.plates[unit.value] = PLATE_SIZES[unit.value].filter((s) => (s === size ? !on : plates.value.includes(s)))
}
</script>

<template>
  <div class="space-y-4">
    <WeightField v-model="weight" label="Target weight, bar included" />

    <div class="space-y-3" aria-live="polite">
      <p v-if="!found" class="bg-card rounded-lg border p-4 text-sm">Enter a target weight to see the plates.</p>
      <p v-else-if="!found.below" class="bg-card rounded-lg border p-4 text-sm">That is lighter than the bar, which weighs {{ plain(bar) }} {{ unit }}.</p>
      <LoadCard v-else-if="exact" title="Load" :load="found.below" />
      <p v-else-if="!found.above" class="bg-card rounded-lg border p-4 text-sm">Select at least one plate size below.</p>
      <template v-else>
        <p class="text-sm">These plates can't make {{ plain(target!) }} {{ unit }}. The closest weights are:</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <LoadCard title="Lighter" :load="found.below" />
          <LoadCard title="Heavier" :load="found.above" />
        </div>
      </template>
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">Bar and plates</CardTitle>
        <CardDescription>What your gym has, saved separately for kilograms and pounds.</CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="flex items-center justify-between gap-4">
          <Label :for="barId">Bar weight ({{ unit }})</Label>
          <div class="w-28"><SetField :id="barId" v-model="barWeight" :label="`Bar weight (${unit})`" :format="plain" :parse="parseBar" inputmode="decimal" /></div>
        </div>
        <div role="group" :aria-label="`Available plates in ${unit}`" class="grid grid-cols-4 gap-2">
          <Button
            v-for="size in PLATE_SIZES[unit]"
            :key="size"
            type="button"
            class="h-11 tabular-nums"
            :variant="plates.includes(size) ? 'default' : 'outline'"
            :aria-pressed="plates.includes(size)"
            @click="toggle(size)"
          >
            {{ plain(size) }}
          </Button>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
