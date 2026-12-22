<script setup lang="ts">
import { ChevronRightIcon, TrophyIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import SearchInput from '@/components/forms/SearchInput.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { useLoader } from '@/composables/useLoader'
import { dayToDate } from '@/lib/dates'
import { filterExercises } from '@/lib/exercises'
import { formatDate } from '@/lib/format'
import { bestOf, metricText } from '@/lib/progress'
import { RECORD_LABEL, formatRecord } from '@/lib/workout'
import { db } from '@/services/db'
import { useExercisesStore } from '@/stores/exercises'
import { useSettingsStore } from '@/stores/settings'
import type { Records } from '@/types/insights'
import type { ExerciseType } from '@/types/training'

/** The best result of each exercise, and the workouts that set a new one. */
const VIEWS = [
  { value: 'best', label: 'Best results' },
  { value: 'newest', label: 'Newest' },
] as const
type View = (typeof VIEWS)[number]['value']
const MAIN = { weight_reps: 'weight', reps: 'reps', distance_time: 'distance', time: 'time' } as const satisfies Record<ExerciseType, string>

const route = useRoute()
const router = useRouter()
const library = useExercisesStore()
const prefs = useSettingsStore()
const view = computed<View>({
  get: () => (route.query.view === 'newest' ? 'newest' : 'best'),
  set: (v) => void router.replace({ path: route.path, query: { view: v === 'newest' ? v : undefined } }),
})

const records = ref<Records>({ exercises: [], newest: [] })
const { status, error, load } = useLoader(async () => {
  const [found] = await Promise.all([db.recordList(), library.load()])
  if (library.error) throw new Error(library.error)
  records.value = found
})
onMounted(load)

const search = ref('')
const day = (date: string) => formatDate(dayToDate(date))
const colour = (categoryId: number | null) => library.categoryById.get(categoryId ?? 0)?.colour
const best = computed(() => {
  const done = new Map(records.value.exercises.map((b) => [b.exerciseId, b]))
  return filterExercises(library.exercises, 'all', search.value).flatMap((e) => {
    const bests = done.get(e.id)
    // Bodyweight sets of a weighted exercise have no weight, only reps.
    const metric = bests && !bests[MAIN[e.exerciseType]] ? (e.exerciseType === 'distance_time' ? 'time' : 'reps') : MAIN[e.exerciseType]
    const main = bests?.[metric]
    if (!main) return []
    const oneRepMax = e.exerciseType === 'weight_reps' ? bestOf(bests, 'estimated_1rm', prefs.settings.oneRepMaxFormula) : null
    return [
      {
        id: e.id,
        name: e.name,
        colour: colour(e.categoryId),
        value: metricText(metric, prefs.settings).text(main.value),
        facts: [day(main.date), oneRepMax && `1RM about ${metricText('estimated_1rm', prefs.settings).text(oneRepMax.value)}`].filter(Boolean).join(' · '),
      },
    ]
  })
})
const newest = computed(() =>
  records.value.newest.flatMap((r) => {
    const e = library.byId.get(r.exerciseId)
    if (!e) return []
    const value = formatRecord({ exerciseName: e.name, exerciseType: e.exerciseType, value: r.value }, prefs.settings)
    return [{ key: `${r.workoutId}-${r.exerciseId}`, workoutId: r.workoutId, name: e.name, colour: colour(e.categoryId), value, facts: `${RECORD_LABEL[e.exerciseType]} · ${day(r.date)}` }]
  }),
)
const row = 'hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-[3px]'
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Personal records" description="Your best lifts, reps, distances and times." :icon="TrophyIcon" />
    <DataState :status="status" :error="error" @retry="load">
      <Empty v-if="!records.exercises.length" class="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>No records yet</EmptyTitle>
          <EmptyDescription>Finish a workout on <RouterLink to="/">Today</RouterLink>; your best results appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
      <template v-else>
        <ChoiceGroup v-model="view" label="View" :options="VIEWS" />
        <template v-if="view === 'best'">
          <SearchInput v-model="search" class="h-11" placeholder="Search" aria-label="Search exercises" />
          <ul v-if="best.length" class="bg-card divide-y rounded-lg border">
            <li v-for="r in best" :key="r.id">
              <RouterLink :to="`/progress/${r.id}`" :class="row">
                <ColourDot :colour="r.colour" />
                <span class="min-w-0 flex-1"><span class="block font-medium break-words">{{ r.name }}</span><span class="text-muted-foreground">{{ r.facts }}</span></span>
                <span class="shrink-0 font-medium tabular-nums">{{ r.value }}</span>
                <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="text-muted-foreground py-6 text-center text-sm">No exercises match.</p>
        </template>
        <ul v-else-if="newest.length" class="bg-card divide-y rounded-lg border">
          <li v-for="r in newest" :key="r.key">
            <RouterLink :to="`/history/${r.workoutId}`" :class="row">
              <ColourDot :colour="r.colour" />
              <span class="min-w-0 flex-1"><span class="block font-medium break-words">{{ r.name }}</span><span class="text-muted-foreground">{{ r.facts }}</span></span>
              <span class="shrink-0 font-medium tabular-nums">{{ r.value }}</span>
              <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
        <p v-else class="text-muted-foreground py-6 text-center text-sm">A record appears here when a workout beats an earlier one.</p>
      </template>
    </DataState>
  </div>
</template>
