<script setup lang="ts">
import { CalculatorIcon } from '@lucide/vue'
import { computed, type Component } from 'vue'
import BackLink from '@/components/shared/BackLink.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { findSection } from '@/config/navigation'
import { TOOL_DESCRIPTIONS } from './descriptions'
import BmiCalculator from './BmiCalculator.vue'
import BodyFatCalculator from './BodyFatCalculator.vue'
import CalorieCalculator from './CalorieCalculator.vue'
import MacroCalculator from './MacroCalculator.vue'
import OneRepMaxCalculator from './OneRepMaxCalculator.vue'
import PaceCalculator from './PaceCalculator.vue'
import PlateCalculator from './PlateCalculator.vue'
import SetCalculator from './SetCalculator.vue'

const props = defineProps<{ slug: string }>()
const title = computed(() => findSection('tools')!.children?.find((c) => c.slug === props.slug)?.title ?? 'Tools')
const calculators: Record<string, Component> = {
  '1rm-calculator': OneRepMaxCalculator,
  'set-calculator': SetCalculator,
  'plate-calculator': PlateCalculator,
  'pace-calculator': PaceCalculator,
  'bmi-calculator': BmiCalculator,
  'calorie-calculator': CalorieCalculator,
  'body-fat-calculator': BodyFatCalculator,
  'macro-calculator': MacroCalculator,
}
</script>

<template>
  <div class="page max-w-3xl">
    <BackLink to="/tools">Tools</BackLink>
    <PageHeader :title="title" :description="TOOL_DESCRIPTIONS[slug]" :icon="CalculatorIcon" />
    <component :is="calculators[slug]" />
  </div>
</template>
