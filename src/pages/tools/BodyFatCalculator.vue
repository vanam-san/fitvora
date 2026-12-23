<script setup lang="ts">
import { computed } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import HeightField from '@/components/forms/HeightField.vue'
import LengthField from '@/components/forms/LengthField.vue'
import WeightField from '@/components/forms/WeightField.vue'
import AdultsOnly from '@/components/tools/AdultsOnly.vue'
import ResultCard from '@/components/tools/ResultCard.vue'
import { orKnown, useKnownBody } from '@/composables/useKnownBody'
import { useMeasureText } from '@/composables/useMeasureText'
import { useQueryChoice } from '@/composables/useQueryChoice'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { bodyFatPercent } from '@/lib/bodyFat'
import { SEXES } from '@/lib/energy'
import { formatNumber } from '@/lib/format'
import type { Sex } from '@/types/profile'

const known = useKnownBody()
const measure = useMeasureText()
const tape = (name: string) => {
  const last = known.centimetres(name)
  return orKnown(useQueryNumber(name, { min: 1, max: 300 }), () => last.value)
}
const sex = useQueryChoice('sex', SEXES, () => known.profile.value.sex)
const height = orKnown(useQueryNumber('height', { min: 50, max: 280 }), () => known.profile.value.heightCm)
const weight = orKnown(useQueryNumber('weight', { min: 0, max: 2000 }), () => known.kg.value)
const [neck, waist, hips] = [tape('neck'), tape('waist'), tape('hips')]

const complete = computed(() => !!(sex.value && height.value && neck.value && waist.value && (sex.value === 'male' || hips.value)))
const percent = computed(() =>
  complete.value ? bodyFatPercent({ sex: sex.value!, heightCm: height.value!, neckCm: neck.value!, waistCm: waist.value!, hipsCm: hips.value }) : null,
)
const hint = computed(() => (complete.value ? 'These measurements do not fit together. Please check them.' : 'Fill in every field except the weight.'))
const mass = (share: number) => measure('kg').text((weight.value! * share) / 100)
</script>

<template>
  <AdultsOnly v-if="known.minor.value" />
  <div v-else class="space-y-4">
    <div class="space-y-1.5">
      <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">Sex</p>
      <ChoiceGroup :model-value="(sex ?? '') as Sex" label="Sex" :options="SEXES" @update:model-value="(v) => (sex = v)" />
      <p class="text-muted-foreground text-xs">The formula only knows these two.</p>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <HeightField v-model="height" small />
      <WeightField v-model="weight" label="Weight, optional" />
      <LengthField v-model="neck" label="Neck" hint="Just below the larynx" />
      <LengthField v-model="waist" label="Waist" :hint="sex === 'female' ? 'At the narrowest part' : sex === 'male' ? 'At the navel' : 'Women: narrowest part; men: at the navel'" />
      <LengthField v-if="sex !== 'male'" v-model="hips" label="Hips" :hint="sex ? 'At the widest part' : 'At the widest part, women only'" />
    </div>
    <ResultCard title="Estimated body fat" :value="percent === null ? null : `${formatNumber(percent)}%`" :hint="hint">
      <p v-if="weight" class="text-muted-foreground text-sm">About {{ mass(percent!) }} of fat and {{ mass(100 - percent!) }} of everything else.</p>
    </ResultCard>
    <p class="text-muted-foreground text-xs">
      The United States Navy’s formula for adults. It is often off by 3 to 4 points, so it is better for following a change than for one exact number.
    </p>
  </div>
</template>
