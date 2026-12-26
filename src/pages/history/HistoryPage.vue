<script setup lang="ts">
import { CalendarDaysIcon, CalendarRangeIcon, ChevronRightIcon, FootprintsIcon, ListFilterIcon, ListIcon, XIcon } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import HistoryFilterDialog from '@/components/workout/HistoryFilterDialog.vue'
import WorkoutCalendar from '@/components/workout/WorkoutCalendar.vue'
import WorkoutList from '@/components/workout/WorkoutList.vue'
import { useLoader } from '@/composables/useLoader'
import { useNativeAction } from '@/composables/useNativeAction'
import { useStatTexts } from '@/composables/useStatTexts'
import { dayToDate, localDay } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { daysBetween, groupByMonth, monthGrid, openPlanDays, parseDay } from '@/lib/history'
import { db } from '@/services/db'
import { useExercisesStore } from '@/stores/exercises'
import { useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import { useStepsStore } from '@/stores/steps'
import type { HistoryFilter, HistoryPage, PlanDate, WorkoutSummary } from '@/types/training'

/** Past and planned workouts. What is shown is kept in the query, so going back restores it. */
const route = useRoute()
const router = useRouter()
const prefs = useSettingsStore()
const library = useExercisesStore()
const counter = useStepsStore()
const goals = useGoalsStore()
const texts = useStatTexts()
const { busy, run } = useNativeAction()

const today = ref(localDay())
const VIEWS = [
  { value: 'month', label: 'Month', icon: CalendarDaysIcon },
  { value: 'list', label: 'List', icon: ListIcon },
] as const
type View = (typeof VIEWS)[number]['value']

const setQuery = (change: LocationQueryRaw) => void router.replace({ path: route.path, query: { ...route.query, ...change } })
const view = computed<View>({
  get: () => (route.query.view === 'list' ? 'list' : 'month'),
  set: (v) => setQuery({ view: v === 'list' ? v : undefined }),
})
const day = computed<string>({
  get: () => parseDay(route.query.day) ?? today.value,
  set: (d) => setQuery({ day: d === today.value ? undefined : d }),
})
const idOf = (value: unknown) => (typeof value === 'string' && /^\d{1,15}$/.test(value) ? Number(value) : null)
const filter = computed<HistoryFilter>({
  get: () => ({ exerciseId: idOf(route.query.exercise), categoryId: idOf(route.query.category) }),
  set: (f) => setQuery({ exercise: f.exerciseId ?? undefined, category: f.categoryId ?? undefined }),
})
const filtered = computed(() => filter.value.exerciseId !== null || filter.value.categoryId !== null)
const filterName = computed(() => {
  const { exerciseId, categoryId } = filter.value
  if (exerciseId !== null) return library.byId.get(exerciseId)?.name ?? 'Deleted exercise'
  return library.categoryById.get(categoryId ?? 0)?.name ?? 'Deleted category'
})
const filterOpen = ref(false)

const workouts = ref<WorkoutSummary[]>([])
const plan = ref<PlanDate[]>([])
const list = ref<HistoryPage>({ open: [], finished: [], more: false })

/** Everything that decides what is read; a day in the same month changes nothing. */
const wanted = computed(() =>
  JSON.stringify([view.value, view.value === 'month' ? [day.value.slice(0, 7), prefs.settings.weekStartsOn, today.value] : null, filter.value]),
)

async function loadMonth(): Promise<() => void> {
  const { from, to } = monthGrid(day.value.slice(0, 7), prefs.settings.weekStartsOn)
  // The plan keeps no earlier versions, so it says nothing about past days.
  const planFrom = from > today.value ? from : today.value
  const [found, dates] = await Promise.all([
    db.workoutHistory(from, to, filter.value),
    filtered.value || planFrom > to ? [] : db.planDates(planFrom, daysBetween(planFrom, to)),
  ])
  return () => {
    workouts.value = found
    plan.value = openPlanDays(dates, found)
  }
}
async function loadList(): Promise<() => void> {
  const page = await db.workoutHistoryPage(null, filter.value)
  return () => (list.value = page)
}

const { status, error, load } = useLoader(async () => {
  const asked = wanted.value
  try {
    const show = await (view.value === 'month' ? loadMonth() : loadList())
    // A slower answer to an earlier question must not replace a newer one.
    if (asked === wanted.value) show()
  } catch (e) {
    if (asked === wanted.value) throw e
  }
})
watch(wanted, load)
onMounted(() => {
  void library.load()
  // Without them the workouts are still shown.
  void counter.sync()
  void goals.load()
  void load()
})
// The day may have changed while the app was in the background.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') today.value = localDay()
})

const more = () =>
  run('Loading more workouts', async () => {
    const asked = wanted.value
    const shown = list.value.finished
    const page = await db.workoutHistoryPage(shown.at(-1)!.id, filter.value)
    if (asked === wanted.value && list.value.finished === shown) list.value = { ...list.value, finished: [...shown, ...page.finished], more: page.more }
  })

const onDay = computed(() => workouts.value.filter((w) => w.date === day.value))
const planOnDay = computed(() => plan.value.find((d) => d.date === day.value))
/** A filter is about workouts, so it leaves the steps out, like the weekly plan. */
const steps = computed(() => new Map(filtered.value ? [] : counter.days.filter((d) => d.steps > 0).map((d) => [d.date, d.steps] as const)))
const stepGoal = computed(() => goals.targets.stepsPerDay)
const stepsOnDay = computed(() => steps.value.get(day.value) ?? 0)
const months = computed(() => groupByMonth(list.value.finished))
const monthName = (month: string) => formatDate(dayToDate(`${month}-01`), { month: 'long', year: 'numeric' })
</script>

<template>
  <div class="page">
    <PageHeader title="History" description="Past and planned workouts." :icon="CalendarDaysIcon" />
    <DataState :status="status" :error="error" @retry="load">
      <ChoiceGroup v-model="view" label="View" :options="VIEWS" />
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" class="h-11 max-w-full" @click="filterOpen = true">
          <ListFilterIcon /> <span class="truncate">{{ filtered ? filterName : 'All workouts' }}</span>
        </Button>
        <Button v-if="filtered" variant="ghost" class="h-11" @click="filter = { exerciseId: null, categoryId: null }"><XIcon /> Clear filter</Button>
        <Button v-if="view === 'month' && day !== today" variant="ghost" class="ml-auto h-11" @click="day = today">Today</Button>
      </div>

      <div v-if="view === 'month'" class="page-columns">
        <WorkoutCalendar v-model:day="day" :today="today" :workouts="workouts" :plan-days="plan" :steps="steps" :step-goal="stepGoal" />
        <section aria-labelledby="day-heading" class="space-y-2">
          <h2 id="day-heading" class="text-sm font-medium" aria-live="polite">{{ formatDate(dayToDate(day), { dateStyle: 'full' }) }}</h2>
          <WorkoutList v-if="onDay.length" :workouts="onDay" one-day />
          <RouterLink
            v-if="planOnDay"
            :to="day === today ? '/' : '/plan'"
            class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
          >
            <ColourDot :colour="planOnDay.colour" />
            <span class="min-w-0 flex-1">
              <span class="block font-medium break-words">{{ planOnDay.routineName }}</span>
              <span class="text-muted-foreground flex items-center gap-1"><CalendarRangeIcon class="size-3.5" aria-hidden="true" /> Weekly plan</span>
            </span>
            <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          </RouterLink>
          <p v-if="!onDay.length && !planOnDay" class="text-muted-foreground text-sm">
            {{ filtered ? 'No matching workouts on this day.' : 'No workouts on this day.' }}
          </p>
          <RouterLink
            v-if="stepsOnDay"
            :to="{ path: '/steps', query: { day } }"
            class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
          >
            <FootprintsIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <span class="block font-medium break-words">{{ texts.steps.text(stepsOnDay) }}</span>
              <span v-if="stepGoal !== null && stepsOnDay >= stepGoal" class="text-muted-foreground block">Goal reached</span>
            </span>
            <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          </RouterLink>
        </section>
      </div>

      <template v-else>
        <Empty v-if="!list.open.length && !list.finished.length" class="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{{ filtered ? 'No matching workouts' : 'No workouts yet' }}</EmptyTitle>
            <EmptyDescription v-if="filtered">Choose another category or exercise, or clear the filter.</EmptyDescription>
            <EmptyDescription v-else>Start one from <RouterLink to="/">Today</RouterLink>; it appears here when you finish it.</EmptyDescription>
          </EmptyHeader>
        </Empty>
        <section v-if="list.open.length" aria-labelledby="open-heading" class="space-y-2">
          <h2 id="open-heading" class="text-sm font-medium">Planned</h2>
          <WorkoutList :workouts="list.open" />
        </section>
        <section v-for="g in months" :key="g.month" :aria-labelledby="`month-${g.month}`" class="space-y-2">
          <h2 :id="`month-${g.month}`" class="text-sm font-medium">{{ monthName(g.month) }}</h2>
          <WorkoutList :workouts="g.workouts" />
        </section>
        <Button v-if="list.more" variant="outline" class="h-11 w-full" :disabled="busy" @click="more">Show earlier workouts</Button>
      </template>
    </DataState>
    <HistoryFilterDialog v-model:open="filterOpen" @pick="(f) => (filter = f)" />
  </div>
</template>
