import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { localDay } from '@/lib/dates'
import { db } from '@/services/db'
import type { ExerciseGoal, ExerciseGoalMetric, Targets } from '@/types/insights'

export const NO_TARGETS: Targets = { workoutsPerWeek: null, stepsPerDay: null, calories: null, protein: null, carbohydrates: null, fat: null, fibre: null }

/** Goals for exercises, workouts per week and daily nutrition. Body goals are in the body store. */
export const useGoalsStore = defineStore('goals', () => {
  const exercises = ref<ExerciseGoal[]>([])
  const targets = ref<Targets>({ ...NO_TARGETS })
  const { status, error, load } = useLoader(async () => {
    const goals = await db.goalList()
    exercises.value = goals.exercises
    targets.value = goals.targets
  })

  async function change(action: Promise<void>): Promise<void> {
    await action
    await load()
  }

  return {
    exercises,
    targets,
    status,
    error,
    load,
    /** Null removes the goal. */
    setExercise: (id: number, metric: ExerciseGoalMetric, target: number | null) => change(db.exerciseGoalSet(id, metric, target, localDay())),
    setTargets: (next: Targets) => change(db.targetsSet(next)),
  }
})
