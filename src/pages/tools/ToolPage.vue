<script setup lang="ts">
import { CalculatorIcon } from '@lucide/vue'
import { computed, type Component } from 'vue'
import BackLink from '@/components/shared/BackLink.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { findSection } from '@/config/navigation'
import { TOOL_DESCRIPTIONS } from './descriptions'
import OneRepMaxCalculator from './OneRepMaxCalculator.vue'
import PlateCalculator from './PlateCalculator.vue'
import SetCalculator from './SetCalculator.vue'

const props = defineProps<{ slug: string }>()
const title = computed(() => findSection('tools')!.children?.find((c) => c.slug === props.slug)?.title ?? 'Tools')
const calculators: Record<string, Component> = {
  '1rm-calculator': OneRepMaxCalculator,
  'set-calculator': SetCalculator,
  'plate-calculator': PlateCalculator,
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <BackLink to="/tools">Tools</BackLink>
    <PageHeader :title="title" :description="TOOL_DESCRIPTIONS[slug]" :icon="CalculatorIcon" />
    <component :is="calculators[slug]" />
  </div>
</template>
