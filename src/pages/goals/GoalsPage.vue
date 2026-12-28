<script setup lang="ts">
import { ChevronRightIcon, PencilIcon, PlusIcon, TargetIcon } from '@lucide/vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ExerciseGoalDialog from '@/components/goals/ExerciseGoalDialog.vue'
import GoalProgress from '@/components/goals/GoalProgress.vue'
import TargetsDialog from '@/components/goals/TargetsDialog.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import ExerciseChooser from '@/components/training/ExerciseChooser.vue'
import { Button } from '@/components/ui/button'
import { useLoader } from '@/composables/useLoader'
import { useMeasureText } from '@/composables/useMeasureText'
import { useTargetProgress } from '@/composables/useTargetProgress'
import { goalText } from '@/lib/body'
import { METRIC_LABEL, bestOf, goalPercent, metricText } from '@/lib/progress'
import { db } from '@/services/db'
import { useBodyStore } from '@/stores/body'
import { useExercisesStore } from '@/stores/exercises'
import { useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import type { ExerciseBests, ExerciseGoalMetric } from '@/types/insights'
import type { Exercise } from '@/types/training'

/** Every goal with how far it is. */
const goals = useGoalsStore()
const library = useExercisesStore()
const body = useBodyStore()
const prefs = useSettingsStore()
const measure = useMeasureText()
const targets = useTargetProgress()

const bests = ref(new Map<number, ExerciseBests>())
const { status, error, load } = useLoader(async () => {
  const [records] = await Promise.all([db.recordList(), targets.load(), library.load(), body.load()])
  const failed = targets.error.value ?? library.error ?? body.error
  if (failed) throw new Error(failed)
  bests.value = new Map(records.exercises.map((e) => [e.exerciseId, e]))
})
onMounted(load)

const hasTargets = computed(() => !!targets.week.value || !!targets.steps.value || targets.nutrients.value.length > 0)
const exerciseRows = computed(() =>
  goals.exercises.flatMap((g) => {
    const exercise = library.byId.get(g.exerciseId)
    if (!exercise) return []
    const { text } = metricText(g.metric, prefs.settings)
    const done = bests.value.get(g.exerciseId)
    const best = (done && bestOf(done, g.metric, prefs.settings.oneRepMaxFormula)?.value) ?? 0
    return [
      {
        exercise,
        metric: g.metric,
        label: `${exercise.name}: ${METRIC_LABEL[g.metric].toLowerCase().replace('1rm', '1RM')}`,
        text: `${best ? text(best) : '–'} / ${text(g.target)}`,
        percent: goalPercent(best, g.target),
      },
    ]
  }),
)
const bodyRows = computed(() => body.types.flatMap((t) => (t.goal ? [{ id: t.id, name: t.name, text: goalText(t, measure(t.unit))! }] : [])))

const targetsOpen = ref(false)
const chooserOpen = ref(false)
const goalOpen = ref(false)
const chosen = ref<{ exercise: Exercise; metric?: ExerciseGoalMetric }>()
async function edit(exercise: Exercise, metric?: ExerciseGoalMetric) {
  chosen.value = { exercise, metric }
  // The dialog has to exist for the exercise before it opens.
  await nextTick()
  goalOpen.value = true
}
const row = 'hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm outline-none focus-visible:ring-[3px]'
</script>

<template>
  <div class="page space-y-6">
    <PageHeader title="Goals" description="What you are working towards." :icon="TargetIcon" />
    <DataState :status="status" :error="error" @retry="load">
      <div class="page-columns">
        <div class="space-y-6">
          <section aria-labelledby="targets-heading" class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h2 id="targets-heading" class="text-sm font-medium">Each week and day</h2>
              <Button variant="outline" class="h-11" @click="targetsOpen = true"><PencilIcon /> {{ hasTargets ? 'Edit' : 'Set goals' }}</Button>
            </div>
            <div v-if="hasTargets" class="bg-card space-y-4 rounded-lg border p-4">
              <GoalProgress v-if="targets.week.value" v-bind="targets.week.value" />
              <GoalProgress v-if="targets.steps.value" v-bind="targets.steps.value" />
              <GoalProgress v-for="n in targets.nutrients.value" :key="n.label" v-bind="n" :label="`${n.label} today`" />
            </div>
            <p v-else class="text-muted-foreground text-sm">Workouts per week, steps, calories, protein, carbs, fat and fibre.</p>
          </section>

          <section aria-labelledby="body-goals-heading" class="space-y-2">
            <h2 id="body-goals-heading" class="text-sm font-medium">Body</h2>
            <ul v-if="bodyRows.length" class="bg-card divide-y rounded-lg border">
              <li v-for="b in bodyRows" :key="b.id">
                <RouterLink :to="`/body/${b.id}`" :class="row">
                  <span class="min-w-0 flex-1"><span class="block break-words">{{ b.name }}</span><span class="text-muted-foreground">{{ b.text }}</span></span>
                  <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                </RouterLink>
              </li>
            </ul>
            <p v-else class="text-muted-foreground text-sm">Open a measurement in <RouterLink to="/body" class="text-foreground underline underline-offset-4">Body</RouterLink> to set a goal for it.</p>
          </section>
        </div>

        <section aria-labelledby="exercise-goals-heading" class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h2 id="exercise-goals-heading" class="text-sm font-medium">Exercises</h2>
            <Button variant="outline" class="h-11" @click="chooserOpen = true"><PlusIcon /> Add goal</Button>
          </div>
          <ul v-if="exerciseRows.length" class="bg-card divide-y rounded-lg border">
            <li v-for="g in exerciseRows" :key="`${g.exercise.id}-${g.metric}`">
              <button type="button" :class="row" @click="edit(g.exercise, g.metric)"><span class="sr-only">Edit goal:</span><GoalProgress class="flex-1" :label="g.label" :text="g.text" :percent="g.percent" /></button>
            </li>
          </ul>
          <p v-else class="text-muted-foreground text-sm">A weight, reps, distance or time to reach.</p>
        </section>
      </div>

      <TargetsDialog v-model:open="targetsOpen" />
      <ExerciseChooser v-model:open="chooserOpen" title="Add a goal" description="Choose the exercise it is for." @pick="(e) => edit(e)" />
      <ExerciseGoalDialog v-if="chosen" v-model:open="goalOpen" :exercise="chosen.exercise" :metric="chosen.metric" />
    </DataState>
  </div>
</template>
