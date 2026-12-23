<script setup lang="ts">
import { computed, ref } from 'vue'
import EChart from '@/components/charts/EChart.vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import { useChartTheme } from '@/composables/useChartTheme'
import { useMeasureText } from '@/composables/useMeasureText'
import { CHART_RANGES, chartPoints, measurementChart, type ChartRange } from '@/lib/body'
import { dayToDate, localDay } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import type { Measurement, MeasurementType } from '@/types/body'

const props = defineProps<{ type: MeasurementType; entries: Measurement[] }>()
const measure = useMeasureText()
const theme = useChartTheme()
const range = ref<ChartRange>('90')

const points = computed(() => chartPoints(props.entries, range.value, localDay()))
const text = computed(() => measure(props.type.unit))
const option = computed(() => measurementChart(points.value, props.type.goal?.target ?? null, text.value, theme.value))
const label = computed(() => {
  const [first, last] = [points.value[0], points.value.at(-1)]
  if (!first || !last) return ''
  const at = (p: typeof first) => `${text.value.text(p.value)} on ${formatDate(dayToDate(p.date))}`
  return first === last ? `${props.type.name}: ${at(first)}` : `${props.type.name} from ${at(first)} to ${at(last)}`
})
</script>

<template>
  <div class="space-y-3">
    <ChoiceGroup v-model="range" label="Period" :options="CHART_RANGES" class="[&_button]:px-1" />
    <EChart v-if="points.length" class="chart-bleed" :option="option" :theme="theme" :label="label" height="240px" />
    <p v-else class="text-muted-foreground py-8 text-center text-sm">Nothing logged in this period.</p>
  </div>
</template>
