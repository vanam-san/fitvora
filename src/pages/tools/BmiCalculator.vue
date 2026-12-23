<script setup lang="ts">
import { computed } from 'vue'
import HeightField from '@/components/forms/HeightField.vue'
import WeightField from '@/components/forms/WeightField.vue'
import AdultsOnly from '@/components/tools/AdultsOnly.vue'
import ResultCard from '@/components/tools/ResultCard.vue'
import { orKnown, useKnownBody } from '@/composables/useKnownBody'
import { useMeasureText } from '@/composables/useMeasureText'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { bmiLabel, bodyMassIndex, healthyWeights } from '@/lib/energy'
import { formatNumber } from '@/lib/format'

const known = useKnownBody()
const measure = useMeasureText()
const weight = orKnown(useQueryNumber('weight', { min: 0, max: 2000 }), () => known.kg.value)
const height = orKnown(useQueryNumber('height', { min: 50, max: 280 }), () => known.profile.value.heightCm)

const bmi = computed(() => (weight.value && height.value ? bodyMassIndex(weight.value, height.value) : null))
const healthy = computed(() => {
  if (height.value === null) return ''
  const m = measure('kg')
  const [low, high] = healthyWeights(height.value).map((kg) => formatNumber(Math.round(m.shown(kg))))
  return `${low} to ${high} ${m.unit}`
})
</script>

<template>
  <AdultsOnly v-if="known.minor.value" />
  <div v-else class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <WeightField v-model="weight" label="Weight" />
      <HeightField v-model="height" small />
    </div>
    <ResultCard title="Body mass index" :value="bmi === null ? null : formatNumber(bmi)" hint="Enter a weight and a height.">
      <p class="text-sm font-medium">{{ bmiLabel(bmi!) }}</p>
      <p class="text-muted-foreground text-sm">Healthy weight for this height: {{ healthy }}.</p>
    </ResultCard>
    <table class="w-full text-sm">
      <caption class="sr-only">BMI ranges for adults</caption>
      <thead class="text-muted-foreground text-xs">
        <tr class="border-b">
          <th scope="col" class="px-3 py-2 text-left font-medium">Range</th>
          <th scope="col" class="px-3 py-2 text-right font-medium">BMI</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="[label, range] in [['Underweight', 'below 18.5'], ['Healthy weight', '18.5 to 24.9'], ['Overweight', '25 to 29.9'], ['Obesity', '30 and more']]"
          :key="label"
          class="border-b last:border-0"
          :class="bmi !== null && bmiLabel(bmi) === label && 'bg-accent font-medium'"
        >
          <th scope="row" class="px-3 py-2 text-left font-normal">{{ label }}</th>
          <td class="px-3 py-2 text-right tabular-nums">{{ range }}</td>
        </tr>
      </tbody>
    </table>
    <p class="text-muted-foreground text-xs">For adults, and not medical advice. BMI does not tell muscle from fat.</p>
  </div>
</template>
