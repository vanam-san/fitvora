<script setup lang="ts">
import { computed, onMounted } from 'vue'
import ChartTable from '@/components/charts/ChartTable.vue'
import EChart from '@/components/charts/EChart.vue'
import DataState from '@/components/shared/DataState.vue'
import StatCard from '@/components/shared/StatCard.vue'
import { useChartTheme } from '@/composables/useChartTheme'
import { useStatTexts } from '@/composables/useStatTexts'
import { barChart } from '@/lib/charts'
import { dayToDate } from '@/lib/dates'
import { formatDate, formatNumber } from '@/lib/format'
import { buckets, perBucket, type DayRange } from '@/lib/statistics'
import { averageSteps, stepDistance } from '@/lib/steps'
import { formatDistance } from '@/lib/units'
import { useGoalsStore } from '@/stores/goals'
import { useProfileStore } from '@/stores/profile'
import { useSettingsStore } from '@/stores/settings'
import { useStepsStore } from '@/stores/steps'

/** The steps of a period, for Statistics. It loads by itself, so the rest is shown without waiting for it. */
const props = defineProps<{ days: DayRange; title: string }>()
const store = useStepsStore()
const goals = useGoalsStore()
const profile = useProfileStore()
const prefs = useSettingsStore()
const theme = useChartTheme()
const texts = useStatTexts()
const load = () => Promise.all([store.sync(), goals.load(), profile.load()])
onMounted(load)

const counted = computed(() => store.days.filter((d) => d.steps > 0 && d.date >= props.days.from && d.date <= props.days.to))
const total = computed(() => counted.value.reduce((sum, d) => sum + d.steps, 0))
const best = computed(() => counted.value.reduce((top, d) => (d.steps > top.steps ? d : top), counted.value[0]!))
const goal = computed(() => goals.targets.stepsPerDay)
const reached = computed(() => counted.value.filter((d) => goal.value && d.steps >= goal.value).length)
const distance = computed(() => formatDistance(Math.round(stepDistance(total.value, profile.profile) / 10) * 10, prefs.settings.distanceUnit, prefs.locale))
const chart = computed(() => {
  const parts = buckets(props.days, prefs.settings.weekStartsOn)
  if (parts.length < 2) return null
  const bars = perBucket(parts, counted.value, averageSteps)
  const caption = parts.every((p) => p.from === p.to) ? 'Steps by day' : 'Average steps on a day'
  return {
    caption,
    option: barChart(bars, texts.steps, theme.value, goal.value),
    rows: bars.map((b) => ({ name: b.name, value: texts.steps.text(b.value) })),
    label: `${caption}, ${props.title}. The most: ${texts.steps.text(Math.max(...bars.map((b) => b.value)))}.`,
  }
})
</script>

<template>
  <section aria-labelledby="steps-heading" class="space-y-3">
    <h3 id="steps-heading" class="text-sm font-medium">Steps</h3>
    <DataState :status="store.status" :error="store.error" @retry="load">
      <p v-if="!counted.length" class="text-muted-foreground text-sm">No steps in this period.</p>
      <template v-else>
        <div class="grid grid-cols-2 gap-3">
          <StatCard title="Total" :value="formatNumber(total)" />
          <StatCard title="Average a day" :value="formatNumber(averageSteps(counted))" />
          <StatCard title="Best day" :value="formatNumber(best.steps)" :hint="formatDate(dayToDate(best.date))" />
          <StatCard title="Distance" :value="distance" hint="Estimated" />
        </div>
        <p v-if="goal" class="text-muted-foreground text-sm">Goal reached on {{ formatNumber(reached) }} of {{ counted.length === 1 ? '1 day' : `${formatNumber(counted.length)} days` }} with steps.</p>
        <template v-if="chart">
          <p class="text-muted-foreground text-xs">{{ chart.caption }}</p>
          <EChart class="chart-bleed" :option="chart.option" :theme="theme" :label="chart.label" height="220px" />
          <ChartTable :caption="chart.caption" :rows="chart.rows" />
        </template>
      </template>
    </DataState>
  </section>
</template>
