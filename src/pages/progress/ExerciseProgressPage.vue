<script setup lang="ts">
import { ChevronRightIcon, TargetIcon } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import ChartTable from '@/components/charts/ChartTable.vue'
import EChart from '@/components/charts/EChart.vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import ExerciseGoalDialog from '@/components/goals/ExerciseGoalDialog.vue'
import GoalProgress from '@/components/goals/GoalProgress.vue'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useChartTheme } from '@/composables/useChartTheme'
import { useLoader } from '@/composables/useLoader'
import { openedFrom } from '@/composables/useParentPage'
import { CHART_RANGES, type ChartRange } from '@/lib/body'
import { lineChart } from '@/lib/charts'
import { addDays, dayToDate, localDay } from '@/lib/dates'
import { typeLabel } from '@/lib/exercises'
import { formatDate } from '@/lib/format'
import { METRIC_LABEL, TYPE_METRICS, bestOf, dayBests, goalPercent, isGoalMetric, metricText, repRecords, type Metric } from '@/lib/progress'
import { db } from '@/services/db'
import { useExercisesStore } from '@/stores/exercises'
import { useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import type { ExerciseBests, ExerciseGoalMetric, ProgressSet } from '@/types/insights'

/** One exercise: a graph, goals and records. The graph is kept in the query, so going back restores it. */
const props = defineProps<{ id: number | null }>()
const route = useRoute()
const router = useRouter()
const library = useExercisesStore()
const goals = useGoalsStore()
const prefs = useSettingsStore()
const theme = useChartTheme()
const parent = openedFrom({ '/progress': 'Progress', '/records': 'Personal records', '/goals': 'Goals' }, '/progress')

const sets = ref<ProgressSet[]>([])
const bests = ref<ExerciseBests>()
const exercise = computed(() => library.byId.get(props.id ?? 0))
const { status, error, load } = useLoader(async () => {
  // `/progress/new` has no page.
  if (props.id === null) return void router.replace('/progress')
  const [found, records] = await Promise.all([db.progressSets(props.id), db.recordList(), library.load(), goals.load()])
  const failed = library.error ?? goals.error
  if (failed) throw new Error(failed)
  if (!exercise.value) throw new Error('This exercise no longer exists.')
  sets.value = found
  bests.value = records.exercises.find((e) => e.exerciseId === props.id)
})
watch(() => props.id, load, { immediate: true })

const setQuery = (change: LocationQueryRaw) => void router.replace({ path: route.path, query: { ...route.query, ...change } })
const metrics = computed(() => TYPE_METRICS[exercise.value?.exerciseType ?? 'weight_reps'])
const metric = computed<Metric>({
  get: () => metrics.value.find((m) => m === route.query.metric) ?? metrics.value[0]!,
  set: (m) => setQuery({ metric: m }),
})
const range = computed<ChartRange>({
  get: () => CHART_RANGES.find((r) => r.value === route.query.range)?.value ?? '90',
  set: (r) => setQuery({ range: r }),
})
const flag = (name: string) => computed({ get: () => route.query[name] === '1', set: (on: boolean) => setQuery({ [name]: on ? '1' : undefined }) })
const trend = flag('trend')
const fromZero = flag('zero')

const formula = computed(() => prefs.settings.oneRepMaxFormula)
const text = computed(() => metricText(metric.value, prefs.settings))
const day = (date: string) => formatDate(dayToDate(date))
const points = computed(() => {
  const from = range.value === 'all' ? '' : addDays(localDay(), 1 - Number(range.value))
  return dayBests(sets.value, metric.value, formula.value).filter((p) => p.date >= from)
})
const target = computed(() => goals.exercises.find((g) => g.exerciseId === props.id && g.metric === metric.value)?.target ?? null)
const option = computed(() => lineChart(points.value, text.value, theme.value, { target: target.value, trend: trend.value, fromZero: fromZero.value }))
const chartLabel = computed(() => {
  const [first, last] = [points.value[0], points.value.at(-1)]
  if (!first || !last) return ''
  const at = (p: typeof first) => `${text.value.text(p.value)} on ${day(p.date)}`
  return first === last ? `${METRIC_LABEL[metric.value]}: ${at(first)}` : `${METRIC_LABEL[metric.value]} from ${at(first)} to ${at(last)}`
})
const table = computed(() => points.value.map((p) => ({ name: day(p.date), value: text.value.text(p.value) })).reverse())

const records = computed(() =>
  metrics.value.flatMap((m) => {
    const best = bests.value && bestOf(bests.value, m, formula.value)
    return best ? [{ metric: m, label: METRIC_LABEL[m], value: metricText(m, prefs.settings).text(best.value), date: day(best.date), workoutId: best.workoutId }] : []
  }),
)
const byReps = computed(() => {
  if (!bests.value || exercise.value?.exerciseType !== 'weight_reps') return []
  const { text: show } = metricText('weight', prefs.settings)
  return repRecords(bests.value).map(({ reps, best }) => ({ reps, value: show(best.value), date: day(best.date) }))
})
const goalRows = computed(() =>
  goals.exercises
    .filter((g) => g.exerciseId === props.id)
    .map((g) => {
      const { text: show } = metricText(g.metric, prefs.settings)
      const best = (bests.value && bestOf(bests.value, g.metric, formula.value)?.value) ?? 0
      return { metric: g.metric, label: METRIC_LABEL[g.metric], text: `${best ? show(best) : '–'} / ${show(g.target)}`, percent: goalPercent(best, g.target) }
    }),
)

const goalOpen = ref(false)
const goalMetric = ref<ExerciseGoalMetric>()
function editGoal(m?: ExerciseGoalMetric) {
  goalMetric.value = m ?? (isGoalMetric(metric.value) ? metric.value : undefined)
  goalOpen.value = true
}
const row = 'hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px]'
</script>

<template>
  <div class="page">
    <BackLink :to="parent.to">{{ parent.title }}</BackLink>
    <DataState :status="status" :error="error" @retry="load">
      <template v-if="exercise">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <h2 class="text-xl font-semibold break-words">{{ exercise.name }}</h2>
            <p class="text-muted-foreground text-sm">{{ typeLabel(exercise.exerciseType) }}</p>
          </div>
          <Button variant="outline" class="h-11" @click="editGoal()"><TargetIcon /> Set a goal</Button>
        </div>

        <p v-if="!sets.length" class="text-muted-foreground py-6 text-center text-sm">No finished workout has this exercise yet.</p>
        <div v-else class="page-columns">
          <section aria-label="Graph" class="space-y-3">
            <Select v-if="metrics.length > 1" v-model="metric">
              <SelectTrigger class="w-full data-[size=default]:h-11" aria-label="Graph of"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="m in metrics" :key="m" :value="m" class="min-h-11">{{ METRIC_LABEL[m] }}</SelectItem>
              </SelectContent>
            </Select>
            <ChoiceGroup v-model="range" label="Period" :options="CHART_RANGES" class="[&_button]:px-1" />
            <template v-if="points.length">
              <EChart class="chart-bleed" :option="option" :theme="theme" :label="chartLabel" height="260px" />
              <div class="flex flex-wrap gap-x-6">
                <Label class="min-h-11 gap-3"><Switch v-model="trend" :disabled="points.length < 3" /> Trend line</Label>
                <Label class="min-h-11 gap-3"><Switch v-model="fromZero" /> Start at 0</Label>
              </div>
              <p v-if="metric === 'pace'" class="text-muted-foreground text-xs">Lower is faster.</p>
              <ChartTable :caption="`${METRIC_LABEL[metric]} by day`" :rows="table" />
            </template>
            <p v-else class="text-muted-foreground py-8 text-center text-sm">Nothing to show in this period.</p>
          </section>

          <div class="space-y-4">
            <section v-if="goalRows.length" aria-labelledby="goals-heading" class="space-y-2">
              <h3 id="goals-heading" class="text-sm font-medium">Goals</h3>
              <ul class="bg-card divide-y rounded-lg border">
                <li v-for="g in goalRows" :key="g.metric">
                  <button type="button" :class="row" @click="editGoal(g.metric)"><span class="sr-only">Edit goal:</span><GoalProgress class="flex-1" :label="g.label" :text="g.text" :percent="g.percent" /></button>
                </li>
              </ul>
            </section>

            <section v-if="records.length" aria-labelledby="records-heading" class="space-y-2">
              <h3 id="records-heading" class="text-sm font-medium">Records</h3>
              <ul class="bg-card divide-y rounded-lg border">
                <li v-for="r in records" :key="r.metric">
                  <RouterLink :to="`/history/${r.workoutId}`" :class="row">
                    <span class="min-w-0 flex-1"><span class="block">{{ r.label }}</span><span class="text-muted-foreground">{{ r.date }}</span></span>
                    <span class="font-medium tabular-nums">{{ r.value }}</span>
                    <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                  </RouterLink>
                </li>
              </ul>
            </section>

            <section v-if="byReps.length" aria-labelledby="reps-heading" class="space-y-2">
              <h3 id="reps-heading" class="text-sm font-medium">Heaviest weight by reps</h3>
              <table class="bg-card w-full rounded-lg border text-sm">
                <caption class="text-muted-foreground caption-bottom pt-2 text-left text-xs">A set with more reps also counts for fewer.</caption>
                <thead class="text-muted-foreground text-xs">
                  <tr class="border-b"><th scope="col" class="px-3 py-2 text-left font-medium">Reps</th><th scope="col" class="px-3 py-2 text-right font-medium">Weight</th><th scope="col" class="px-3 py-2 text-right font-medium">Date</th></tr>
                </thead>
                <tbody>
                  <tr v-for="r in byReps" :key="r.reps" class="border-b last:border-0">
                    <th scope="row" class="px-3 py-2 text-left font-normal tabular-nums">{{ r.reps }}</th>
                    <td class="px-3 py-2 text-right font-medium tabular-nums">{{ r.value }}</td>
                    <td class="text-muted-foreground px-3 py-2 text-right">{{ r.date }}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>
        </div>
        <ExerciseGoalDialog v-model:open="goalOpen" :exercise="exercise" :metric="goalMetric" />
      </template>
    </DataState>
  </div>
</template>
