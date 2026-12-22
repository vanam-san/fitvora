<script setup lang="ts">
import { ChartLineIcon, ChevronRightIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import SearchInput from '@/components/forms/SearchInput.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { useLoader } from '@/composables/useLoader'
import { dayToDate } from '@/lib/dates'
import { filterExercises } from '@/lib/exercises'
import { formatDate } from '@/lib/format'
import { db } from '@/services/db'
import { useExercisesStore } from '@/stores/exercises'
import type { ExerciseBests } from '@/types/insights'

/** The exercises that were done, the last one first. */
const library = useExercisesStore()
const done = ref<ExerciseBests[]>([])
const { status, error, load } = useLoader(async () => {
  const [records] = await Promise.all([db.recordList(), library.load()])
  if (library.error) throw new Error(library.error)
  done.value = records.exercises
})
onMounted(load)

const search = ref('')
const rows = computed(() => {
  const matches = new Set(filterExercises(library.exercises, 'all', search.value).map((e) => e.id))
  return done.value
    .filter((b) => matches.has(b.exerciseId))
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate))
    .map((b) => {
      const exercise = library.byId.get(b.exerciseId)!
      return {
        id: b.exerciseId,
        name: exercise.name,
        colour: library.categoryById.get(exercise.categoryId ?? 0)?.colour,
        facts: `${formatDate(dayToDate(b.lastDate))} · ${b.workouts} ${b.workouts === 1 ? 'workout' : 'workouts'}`,
      }
    })
})
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Progress" description="Choose an exercise to see its graphs and records." :icon="ChartLineIcon" />
    <DataState :status="status" :error="error" @retry="load">
      <Empty v-if="!done.length" class="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>No progress yet</EmptyTitle>
          <EmptyDescription>Finish a workout on <RouterLink to="/">Today</RouterLink>; its exercises appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
      <template v-else>
        <SearchInput v-model="search" class="h-11" placeholder="Search" aria-label="Search exercises" />
        <ul v-if="rows.length" class="bg-card divide-y rounded-lg border">
          <li v-for="r in rows" :key="r.id">
            <RouterLink :to="`/progress/${r.id}`" class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-[3px]">
              <ColourDot :colour="r.colour" />
              <span class="min-w-0 flex-1"><span class="block font-medium break-words">{{ r.name }}</span><span class="text-muted-foreground">{{ r.facts }}</span></span>
              <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
        <p v-else class="text-muted-foreground py-6 text-center text-sm">No exercises match.</p>
      </template>
    </DataState>
  </div>
</template>
