<script setup lang="ts">
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, FootprintsIcon } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ChartTable from '@/components/charts/ChartTable.vue'
import EChart from '@/components/charts/EChart.vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import StatCard from '@/components/shared/StatCard.vue'
import StepCounterCard from '@/components/steps/StepCounterCard.vue'
import { Button } from '@/components/ui/button'
import { useChartTheme } from '@/composables/useChartTheme'
import { useNativeAction } from '@/composables/useNativeAction'
import { useStatTexts } from '@/composables/useStatTexts'
import { useStepSession } from '@/composables/useStepSession'
import { barChart } from '@/lib/charts'
import { addDays, dayToDate } from '@/lib/dates'
import { formatDate, formatDay, formatNumber } from '@/lib/format'
import { parseDay } from '@/lib/history'
import { buckets, perBucket, periodRange, periodText } from '@/lib/statistics'
import { averageSteps, milestones } from '@/lib/steps'
import { db } from '@/services/db'
import { runtimePlatform } from '@/services/native'
import { useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import { useStepsStore } from '@/stores/steps'

/** The step counter with its history. */
const PERIODS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const
type Period = (typeof PERIODS)[number]['value']

const onPhone = runtimePlatform() === 'android'
const store = useStepsStore()
const goals = useGoalsStore()
const prefs = useSettingsStore()
const theme = useChartTheme()
const texts = useStatTexts()
const { run } = useNativeAction()
useStepSession({ live: true })

/** A link can open one day, such as from the calendar in History. */
const linked = parseDay(useRoute().query.day)
const asked = linked !== null && linked <= store.today ? linked : null
const period = ref<Period>(asked ? 'day' : 'week')
const day = ref(asked ?? store.today)
const range = computed(() => (period.value === 'day' ? { from: day.value, to: day.value } : periodRange(period.value, day.value, prefs.settings.weekStartsOn)))
const title = computed(() => (period.value === 'day' ? formatDate(dayToDate(day.value), { dateStyle: 'full' }) : periodText(period.value, range.value)))
const step = (by: 1 | -1) => (day.value = period.value === 'day' ? addDays(day.value, by) : periodRange(period.value, day.value, prefs.settings.weekStartsOn, by).from)

/** With the day they are of, so a slow answer never stands under another day. */
const hours = ref<{ day: string; counts: number[] }>()
watch(
  () => [period.value, day.value, store.days] as const,
  async ([by, wanted]) => {
    if (by !== 'day') return
    const counts = await run('Loading the hours', () => db.stepsHours(wanted))
    if (counts && wanted === day.value) hours.value = { day: wanted, counts }
  },
  { immediate: true },
)

const shown = computed(() => store.days.filter((d) => d.date >= range.value.from && d.date <= range.value.to))
const total = computed(() => shown.value.reduce((sum, d) => sum + d.steps, 0))
const best = computed(() => shown.value.reduce<(typeof shown.value)[number] | null>((top, d) => (d.steps > (top?.steps ?? 0) ? d : top), null))
const remarks = computed(() => [
  ...(shown.value.some((d) => d.estimated) ? [`Estimated because counting was interrupted: ${shown.value.filter((d) => d.estimated).map((d) => formatDay(dayToDate(d.date))).join(', ')}.`] : []),
  ...(shown.value.some((d) => d.corrected) ? [`Changed by you: ${shown.value.filter((d) => d.corrected).map((d) => formatDay(dayToDate(d.date))).join(', ')}.`] : []),
])

const hourText = (h: number) => formatDate(new Date(2024, 0, 1, h), { hour: 'numeric', hour12: prefs.settings.timeFormat === '12h' })
const chart = computed(() => {
  const byHour = period.value === 'day'
  const bars = byHour
    ? (hours.value?.day === day.value ? hours.value.counts : []).map((value, h) => ({ label: hourText(h), name: `${hourText(h)} – ${hourText((h + 1) % 24)}`, value }))
    : perBucket(buckets(range.value, prefs.settings.weekStartsOn), shown.value, averageSteps)
  if (!bars.some((b) => b.value > 0)) return null
  const caption = byHour ? 'Steps by hour' : period.value === 'year' ? 'Average steps on a day' : 'Steps by day'
  return {
    caption,
    option: barChart(bars, texts.steps, theme.value, byHour ? null : goals.targets.stepsPerDay),
    rows: bars.filter((b) => b.value > 0).map((b) => ({ name: b.name, value: texts.steps.text(b.value) })),
    label: `${caption}, ${title.value}. The most: ${texts.steps.text(Math.max(...bars.map((b) => b.value)))}.`,
  }
})
const reached = computed(() => milestones(store.days))
</script>

<template>
  <div class="page">
    <PageHeader title="Steps" :description="onPhone ? 'Your steps, counted by the phone.' : 'Your steps by hour, day, week, month and year.'" :icon="FootprintsIcon" />
    <DataState :status="store.status" :error="store.error" @retry="store.sync">
      <div class="page-columns">
        <StepCounterCard />
        <div class="space-y-4">
          <section aria-label="History" class="space-y-3">
            <ChoiceGroup v-model="period" label="Steps by" :options="PERIODS" class="[&_button]:px-1" />
            <div class="flex items-center gap-2">
              <Button variant="outline" size="icon" class="size-11 shrink-0" :aria-label="`Previous ${period}`" @click="step(-1)"><ChevronLeftIcon /></Button>
              <h2 class="min-w-0 flex-1 text-center font-medium break-words" aria-live="polite">{{ title }}</h2>
              <Button variant="outline" size="icon" class="size-11 shrink-0" :disabled="range.to >= store.today" :aria-label="`Next ${period}`" @click="step(1)"><ChevronRightIcon /></Button>
            </div>
            <template v-if="chart">
              <EChart class="chart-bleed" :option="chart.option" :theme="theme" :label="chart.label" height="240px" />
              <ChartTable :caption="chart.caption" :rows="chart.rows" />
            </template>
            <p v-else class="text-muted-foreground py-8 text-center text-sm">No steps in this period.</p>
            <div v-if="total" class="grid grid-cols-2 gap-3">
              <StatCard title="Total" :value="formatNumber(total)" />
              <template v-if="period !== 'day'">
                <StatCard title="Average a day" :value="formatNumber(averageSteps(shown))" />
                <StatCard v-if="best" class="col-span-2" title="Best day" :value="formatNumber(best.steps)" :hint="formatDate(dayToDate(best.date))" />
              </template>
            </div>
            <p v-for="r in remarks" :key="r" class="text-muted-foreground text-xs">{{ r }}</p>
          </section>
          <section aria-labelledby="milestones-heading" class="space-y-2">
            <h2 id="milestones-heading" class="text-sm font-medium">Milestones</h2>
            <p class="text-muted-foreground text-sm">{{ formatNumber(reached.total) }} steps in all.</p>
            <ul class="bg-card divide-y rounded-lg border text-sm">
              <li v-for="m in reached.list" :key="m.steps" class="flex min-h-11 items-center gap-3 px-3 py-2" :class="!m.date && 'text-muted-foreground'">
                <CheckIcon v-if="m.date" class="text-primary size-4 shrink-0" aria-hidden="true" />
                <span v-else class="size-4 shrink-0" />
                <span class="flex-1 tabular-nums">{{ formatNumber(m.steps) }} steps</span>
                <span>{{ m.date ? formatDate(dayToDate(m.date)) : 'Not yet' }}</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </DataState>
  </div>
</template>
