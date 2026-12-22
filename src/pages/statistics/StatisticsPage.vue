<script setup lang="ts">
import { ChartColumnIcon, ChevronLeftIcon, ChevronRightIcon } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import ChartTable from '@/components/charts/ChartTable.vue'
import EChart from '@/components/charts/EChart.vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import NutrientTotals from '@/components/nutrition/NutrientTotals.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import StatCard from '@/components/shared/StatCard.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useChartTheme } from '@/composables/useChartTheme'
import { useLoader } from '@/composables/useLoader'
import { useMeasureText } from '@/composables/useMeasureText'
import { barChart, lineChart, type ChartText } from '@/lib/charts'
import { addDays, dayToDate, localDay } from '@/lib/dates'
import { formatDay, formatNumber } from '@/lib/format'
import { parseDay } from '@/lib/history'
import { PERIODS, averageFood, buckets, hoursText, perBucket, periodRange, periodText, rangeText, sumTraining, trainingValue, type DayRange, type Period } from '@/lib/statistics'
import { displayWeight, formatDistance, formatWeight } from '@/lib/units'
import { db } from '@/services/db'
import { useSettingsStore } from '@/stores/settings'
import type { Statistics, WorkoutStatistics } from '@/types/insights'

/** Totals of a workout or a period. What is shown is kept in the query, so going back restores it. */
const route = useRoute()
const router = useRouter()
const prefs = useSettingsStore()
const measure = useMeasureText()
const theme = useChartTheme()
const today = localDay()

const setQuery = (change: LocationQueryRaw) => void router.replace({ path: route.path, query: { ...route.query, ...change } })
const period = computed<Period>({
  get: () => PERIODS.find((p) => p.value === route.query.by)?.value ?? 'week',
  set: (by) => setQuery({ by }),
})
const day = computed(() => parseDay(route.query.day) ?? today)
const custom = computed(() => {
  const to = parseDay(route.query.to) ?? today
  const from = parseDay(route.query.from) ?? addDays(to, -29)
  return from <= to ? { from, to } : { from: to, to: from }
})
const range = computed(() => {
  if (period.value === 'custom' || period.value === 'workout') return custom.value
  return periodRange(period.value, day.value, prefs.settings.weekStartsOn)
})
const workoutId = computed(() => (typeof route.query.workout === 'string' && /^\d{1,15}$/.test(route.query.workout) ? Number(route.query.workout) : null))
const pickDate = (key: 'from' | 'to', date: Date | undefined) => date && setQuery({ from: custom.value.from, to: custom.value.to, [key]: localDay(date) })

/** The answer together with what was asked, so a title never stands above older numbers. */
const answer = ref<{ period: Period; days: DayRange; range: Statistics | null; workout: WorkoutStatistics | null }>()
const found = computed(() => (answer.value?.period === period.value ? answer.value : undefined))
const wanted = computed(() => (period.value === 'workout' ? `workout ${workoutId.value}` : `${period.value} ${range.value.from} ${range.value.to}`))
const { status, error, load } = useLoader(async () => {
  const asked = wanted.value
  try {
    const [by, days] = [period.value, range.value]
    const result =
      by === 'workout'
        ? { range: null, workout: await db.statisticsWorkout(workoutId.value) }
        : { range: await db.statisticsRange(days.from, days.to), workout: null }
    // A slower answer to an earlier question must not replace a newer one.
    if (asked === wanted.value) answer.value = { period: by, days, ...result }
  } catch (e) {
    if (asked === wanted.value) throw e
  }
})
watch(wanted, load, { immediate: true })

const shownDays = computed(() => found.value?.days ?? range.value)
const title = computed(() => {
  if (period.value === 'workout') return found.value?.workout?.name ?? ''
  return period.value === 'custom' ? rangeText(shownDays.value) : periodText(period.value, shownDays.value)
})
const canGoBack = computed(() => period.value !== 'workout' || !!found.value?.workout?.previous)
const canGoOn = computed(() => (period.value === 'workout' ? !!found.value?.workout?.next : range.value.to < today))
function step(by: 1 | -1) {
  if (period.value === 'workout') setQuery({ workout: (by === 1 ? found.value?.workout?.next : found.value?.workout?.previous) ?? undefined })
  else if (period.value !== 'custom') setQuery({ day: periodRange(period.value, day.value, prefs.settings.weekStartsOn, by).from })
}

const totals = computed(() => found.value?.workout?.totals ?? sumTraining(found.value?.range?.training ?? []))
const categories = computed(() => {
  const list = found.value?.workout?.categories ?? found.value?.range?.categories ?? []
  const most = Math.max(...list.map((c) => c.sets), 1)
  return list.map((c) => ({ ...c, name: c.name ?? 'Uncategorised', share: `${(c.sets / most) * 100}%` }))
})

const parts = computed(() => buckets(shownDays.value, prefs.settings.weekStartsOn))
const count = (one: string, many: string): ChartText => ({ shown: (v) => v, text: (v) => `${formatNumber(v)} ${v === 1 ? one : many}` })
const MEASURES = [
  { value: 'workouts', label: 'Workouts' },
  { value: 'elapsedMs', label: 'Time' },
  { value: 'volumeKg', label: 'Volume' },
  { value: 'sets', label: 'Sets' },
] as const
type Measure = (typeof MEASURES)[number]['value']
const measured = ref<Measure>('workouts')
const measureTexts = computed<Record<Measure, ChartText>>(() => ({
  workouts: count('workout', 'workouts'),
  elapsedMs: { shown: (ms) => Math.round(ms / 60_000), text: hoursText, axis: (min) => hoursText(min * 60_000), steps: [1, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 3000, 6000] },
  volumeKg: { shown: (kg) => displayWeight(kg, prefs.settings.weightUnit), text: (kg) => formatWeight(kg, prefs.settings.weightUnit, prefs.locale) },
  sets: count('set', 'sets'),
}))

const chartOf = (caption: string, bars: { label: string; name: string; value: number }[], text: ChartText) => ({
  caption,
  option: barChart(bars, text, theme.value),
  rows: bars.map((b) => ({ name: b.name, value: text.text(b.value) })),
  label: `${caption}, ${title.value}. The most: ${text.text(Math.max(...bars.map((b) => b.value)))}.`,
})
const trainingChart = computed(() => {
  const name = MEASURES.find((m) => m.value === measured.value)!.label
  return chartOf(name, perBucket(parts.value, found.value?.range?.training ?? [], trainingValue(measured.value)), measureTexts.value[measured.value])
})
const food = computed(() => found.value?.range?.food ?? [])
const foodChart = computed(() =>
  chartOf('Calories on a logged day', perBucket(parts.value, food.value, (days) => averageFood(days).calories), {
    shown: Math.round,
    text: (v) => `${formatNumber(Math.round(v))} kcal`,
  }),
)
const weights = computed(() => {
  const list = found.value?.range?.weights ?? []
  const [first, last] = [list[0], list.at(-1)]
  if (!first || !last) return null
  const m = measure('kg')
  return {
    latest: m.text(last.value),
    change: first === last ? '' : `${m.change(first.value, last.value)} since ${formatDay(dayToDate(first.date))}`,
    option: lineChart(list, m, theme.value),
    label: `Body weight from ${m.text(first.value)} to ${m.text(last.value)}, ${title.value}`,
    rows: list.map((w) => ({ name: formatDay(dayToDate(w.date)), value: m.text(w.value) })).reverse(),
  }
})
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Statistics" description="Totals of your training, food and weight." :icon="ChartColumnIcon" />
    <ChoiceGroup v-model="period" label="Totals by" :options="PERIODS" class="gap-1 [&_button]:px-1 [&_button]:text-xs sm:[&_button]:text-sm" />
    <div v-if="period === 'custom'" class="grid grid-cols-2 gap-3">
      <div class="min-w-0 space-y-1.5 [&_button]:h-11">
        <Label for="statistics-from" class="text-muted-foreground text-xs">From</Label>
        <DatePicker id="statistics-from" :model-value="dayToDate(custom.from)" @update:model-value="(d) => pickDate('from', d)" />
      </div>
      <div class="min-w-0 space-y-1.5 [&_button]:h-11">
        <Label for="statistics-to" class="text-muted-foreground text-xs">To</Label>
        <DatePicker id="statistics-to" :model-value="dayToDate(custom.to)" @update:model-value="(d) => pickDate('to', d)" />
      </div>
    </div>
    <DataState :status="status" :error="error" @retry="load">
      <p v-if="period === 'workout' && found && !found.workout" class="text-muted-foreground py-8 text-center text-sm">No finished workouts yet.</p>
      <template v-else-if="found">
        <div v-if="period !== 'custom'" class="flex items-center gap-2">
          <Button variant="outline" size="icon" class="size-11 shrink-0" :disabled="!canGoBack" :aria-label="`Previous ${period}`" @click="step(-1)"><ChevronLeftIcon /></Button>
          <h2 class="min-w-0 flex-1 text-center font-medium break-words" aria-live="polite">
            {{ title }}
            <span v-if="found.workout" class="text-muted-foreground block text-sm font-normal">{{ formatDay(dayToDate(found.workout.date)) }}</span>
          </h2>
          <Button variant="outline" size="icon" class="size-11 shrink-0" :disabled="!canGoOn" :aria-label="`Next ${period}`" @click="step(1)"><ChevronRightIcon /></Button>
        </div>

        <section aria-labelledby="training-heading" class="space-y-3">
          <h3 id="training-heading" class="text-sm font-medium">Training</h3>
          <p v-if="!totals.workouts" class="text-muted-foreground text-sm">No finished workouts in this period.</p>
          <template v-else>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatCard v-if="!found.workout" title="Workouts" :value="formatNumber(totals.workouts)" />
              <StatCard title="Time" :value="hoursText(totals.elapsedMs)" />
              <StatCard title="Sets" :value="formatNumber(totals.sets)" />
              <StatCard v-if="totals.reps" title="Reps" :value="formatNumber(totals.reps)" />
              <StatCard v-if="totals.volumeKg" title="Volume" :value="formatWeight(totals.volumeKg, prefs.settings.weightUnit, prefs.locale)" />
              <StatCard v-if="totals.distanceM" title="Distance" :value="formatDistance(totals.distanceM, prefs.settings.distanceUnit, prefs.locale)" />
            </div>
            <template v-if="found.range && parts.length > 1">
              <ChoiceGroup v-model="measured" label="Graph of" :options="MEASURES" class="[&_button]:px-1" />
              <EChart :option="trainingChart.option" :theme="theme" :label="trainingChart.label" height="220px" />
              <ChartTable :caption="trainingChart.caption" :rows="trainingChart.rows" />
            </template>
            <Button v-if="found.workout" variant="outline" class="h-11 w-full" as-child><RouterLink :to="`/history/${found.workout.id}`">Open this workout</RouterLink></Button>
          </template>
        </section>

        <section v-if="categories.length" aria-labelledby="categories-heading" class="space-y-3">
          <h3 id="categories-heading" class="text-sm font-medium">Sets by category</h3>
          <ul class="bg-card space-y-3 rounded-lg border p-4 text-sm">
            <li v-for="c in categories" :key="c.name" class="space-y-1.5">
              <p class="flex items-center gap-2"><ColourDot :colour="c.colour" /><span class="min-w-0 flex-1 break-words">{{ c.name }}</span><span class="tabular-nums">{{ formatNumber(c.sets) }}</span></p>
              <div class="bg-muted h-2 rounded-full" aria-hidden="true"><div class="bg-primary h-full rounded-full" :style="{ width: c.share }" /></div>
            </li>
          </ul>
        </section>

        <template v-if="found.range">
          <section aria-labelledby="food-heading" class="space-y-3">
            <h3 id="food-heading" class="text-sm font-medium">Food</h3>
            <p v-if="!food.length" class="text-muted-foreground text-sm">No food logged in this period.</p>
            <template v-else>
              <p class="text-muted-foreground text-sm">Average of the {{ food.length === 1 ? 'one day' : `${food.length} days` }} with food.</p>
              <NutrientTotals :total="averageFood(food)" />
              <template v-if="parts.length > 1">
                <p class="text-muted-foreground text-xs">{{ foodChart.caption }}</p>
                <EChart :option="foodChart.option" :theme="theme" :label="foodChart.label" height="220px" />
                <ChartTable :caption="foodChart.caption" :rows="foodChart.rows" />
              </template>
            </template>
          </section>
          <section aria-labelledby="weight-heading" class="space-y-3">
            <h3 id="weight-heading" class="text-sm font-medium">Body weight</h3>
            <p v-if="!weights" class="text-muted-foreground text-sm">No weight logged in this period.</p>
            <template v-else>
              <p class="text-sm"><span class="text-xl font-semibold tabular-nums">{{ weights.latest }}</span> <span class="text-muted-foreground">{{ weights.change }}</span></p>
              <EChart :option="weights.option" :theme="theme" :label="weights.label" height="220px" />
              <ChartTable caption="Body weight by day" :rows="weights.rows" />
            </template>
          </section>
        </template>
      </template>
    </DataState>
  </div>
</template>
