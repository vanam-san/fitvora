<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CountField from '@/components/forms/CountField.vue'
import FormulaSelect from '@/components/forms/FormulaSelect.vue'
import WeightField from '@/components/forms/WeightField.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { MAX_ESTIMATE_REPS, estimateOneRepMax, weightForReps } from '@/lib/oneRepMax'
import { formatWeight } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

const prefs = useSettingsStore()
const weight = useQueryNumber('weight', { min: 0, max: 2000 })
const typedReps = useQueryNumber('reps', { min: 1, max: MAX_ESTIMATE_REPS })
const reps = computed({ get: () => Math.round(typedReps.value ?? 5), set: (value: number | null) => (typedReps.value = value) })

const oneRepMax = computed(() => (weight.value ? estimateOneRepMax(weight.value, reps.value, prefs.settings.oneRepMaxFormula) : null))
const show = (kg: number) => formatWeight(kg, prefs.settings.weightUnit, prefs.locale)
const rows = computed(() =>
  oneRepMax.value === null
    ? []
    : Array.from({ length: MAX_ESTIMATE_REPS - 1 }, (_, i) => ({
        reps: i + 2,
        weight: show(weightForReps(oneRepMax.value!, i + 2, prefs.settings.oneRepMaxFormula)),
      })),
)
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <WeightField v-model="weight" label="Weight" />
      <CountField v-model="reps" label="Reps" :min="1" :max="MAX_ESTIMATE_REPS" />
    </div>
    <div class="space-y-1.5">
      <Label for="calculator-formula" class="text-muted-foreground text-xs">Formula</Label>
      <FormulaSelect id="calculator-formula" class="w-full data-[size=default]:h-11" />
    </div>

    <div class="bg-card rounded-lg border p-4" aria-live="polite">
      <p class="text-muted-foreground text-sm">Estimated 1RM</p>
      <p v-if="oneRepMax !== null" class="text-3xl font-semibold tracking-tight tabular-nums">{{ show(oneRepMax) }}</p>
      <p v-else class="text-sm">Enter the weight and reps of a hard set.</p>
    </div>

    <template v-if="oneRepMax !== null">
      <Button as-child variant="outline" class="h-11 w-full">
        <RouterLink :to="{ path: '/tools/set-calculator', query: { weight: oneRepMax } }">Plan sets from this 1RM</RouterLink>
      </Button>
      <table class="w-full text-sm">
        <caption class="sr-only">Estimated best weight for 2 to 15 reps</caption>
        <thead class="text-muted-foreground text-xs">
          <tr class="border-b">
            <th scope="col" class="px-3 py-2 text-left font-medium">Best for</th>
            <th scope="col" class="px-3 py-2 text-right font-medium">Weight</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.reps" class="border-b last:border-0" :class="r.reps === reps && 'bg-accent font-medium'">
            <th scope="row" class="px-3 py-2 text-left font-normal">{{ r.reps }} reps</th>
            <td class="px-3 py-2 text-right tabular-nums">{{ r.weight }}</td>
          </tr>
        </tbody>
      </table>
    </template>
    <p class="text-muted-foreground text-xs">These are estimates. They are closest for sets of 10 reps or fewer.</p>
  </div>
</template>
