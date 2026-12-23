<script setup lang="ts">
import { computed, useId } from 'vue'
import { RouterLink } from 'vue-router'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import CountField from '@/components/forms/CountField.vue'
import HeightField from '@/components/forms/HeightField.vue'
import WeightField from '@/components/forms/WeightField.vue'
import AdultsOnly from '@/components/tools/AdultsOnly.vue'
import ResultCard from '@/components/tools/ResultCard.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { orKnown, useKnownBody } from '@/composables/useKnownBody'
import { useQueryChoice } from '@/composables/useQueryChoice'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { ACTIVITIES, ADULT_AGE, AIMS, SEXES, energyFor } from '@/lib/energy'
import { formatNumber } from '@/lib/format'
import type { Activity, Sex } from '@/types/profile'

const known = useKnownBody()
const id = useId()
const weight = orKnown(useQueryNumber('weight', { min: 0, max: 2000 }), () => known.kg.value)
const height = orKnown(useQueryNumber('height', { min: 50, max: 280 }), () => known.profile.value.heightCm)
const age = orKnown(useQueryNumber('age', { min: ADULT_AGE, max: 120 }), () => known.age.value)
const sex = useQueryChoice('sex', SEXES, () => known.profile.value.sex)
const activity = useQueryChoice('activity', ACTIVITIES, () => known.profile.value.activity)
const aim = useQueryChoice('aim', AIMS, () => known.profile.value.aim)

const energy = computed(() =>
  weight.value && height.value && age.value && sex.value && activity.value
    ? energyFor({ kg: weight.value, heightCm: height.value, age: age.value, sex: sex.value, activity: activity.value, aim: aim.value })
    : null,
)
const kcal = (value: number) => `${formatNumber(value)} kcal`
</script>

<template>
  <AdultsOnly v-if="known.minor.value" />
  <div v-else class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <WeightField v-model="weight" label="Weight" />
      <HeightField v-model="height" small />
    </div>
    <CountField v-model="age" label="Age" :min="ADULT_AGE" :max="120" :start="30" optional placeholder="–" />
    <div class="space-y-1.5">
      <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">Sex</p>
      <ChoiceGroup :model-value="(sex ?? '') as Sex" label="Sex" :options="SEXES" @update:model-value="(v) => (sex = v)" />
      <p class="text-muted-foreground text-xs">The formula only knows these two.</p>
    </div>
    <div class="space-y-1.5">
      <Label :for="`${id}-activity`" class="text-muted-foreground text-xs">Activity level</Label>
      <NativeSelect
        :id="`${id}-activity`"
        class="h-auto min-h-11 w-full"
        placeholder="Choose"
        :model-value="activity ?? undefined"
        @update:model-value="(v: Activity | undefined) => v && (activity = v)"
      >
        <NativeSelectOption v-for="a in ACTIVITIES" :key="a.value" :value="a.value">{{ a.label }}: {{ a.hint.toLowerCase() }}</NativeSelectOption>
      </NativeSelect>
    </div>
    <div class="space-y-1.5">
      <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">The weight should</p>
      <ChoiceGroup v-model="aim" label="The weight should" :options="AIMS" />
    </div>

    <ResultCard title="Calories a day" :value="energy && kcal(energy.goal)" hint="Fill in every field above.">
      <p v-if="energy!.limited" class="text-muted-foreground text-sm">Not set below the calories at rest.</p>
      <dl class="divide-y border-t text-sm">
        <div class="flex justify-between gap-3 py-2"><dt>At rest</dt><dd class="font-medium tabular-nums">{{ kcal(energy!.rest) }}</dd></div>
        <div class="flex justify-between gap-3 py-2"><dt>With this activity</dt><dd class="font-medium tabular-nums">{{ kcal(energy!.daily) }}</dd></div>
      </dl>
    </ResultCard>
    <Button v-if="energy" as-child variant="outline" class="h-11 w-full">
      <RouterLink :to="{ path: '/tools/macro-calculator', query: { calories: energy.goal } }">Split into protein, carbs and fat</RouterLink>
    </Button>
    <p class="text-muted-foreground text-xs">For adults, and not medical advice. Real needs can differ by 10% or more.</p>
  </div>
</template>
