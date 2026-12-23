import { computed, ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { localDay } from '@/lib/dates'
import { NUTRIENTS, formatNutrient } from '@/lib/nutrition'
import { formatNumber } from '@/lib/format'
import { goalPercent } from '@/lib/progress'
import { sumTraining, weekOf } from '@/lib/statistics'
import { db } from '@/services/db'
import { useGoalsStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import { useStepsStore } from '@/stores/steps'
import type { FoodDay } from '@/types/insights'

/** This week's workouts and today's food and steps, next to the goals for them. */
export function useTargetProgress() {
  const goals = useGoalsStore()
  const prefs = useSettingsStore()
  const counter = useStepsStore()
  const workouts = ref(0)
  const food = ref<FoodDay | null>(null)

  const { status, error, load } = useLoader(async () => {
    const today = localDay()
    const week = weekOf(today, prefs.settings.weekStartsOn)
    const [found] = await Promise.all([db.statisticsRange(week.from, week.to), goals.load()])
    if (goals.error) throw new Error(goals.error)
    workouts.value = sumTraining(found.training).workouts
    food.value = found.food.find((d) => d.date === today) ?? null
  })

  const week = computed(() => {
    const target = goals.targets.workoutsPerWeek
    return target === null ? null : { label: 'Workouts this week', text: `${workouts.value} / ${target}`, percent: goalPercent(workouts.value, target) }
  })
  /** One row for each nutrient that has a goal. */
  const nutrients = computed(() =>
    NUTRIENTS.flatMap(({ key, label, unit }) => {
      const target = goals.targets[key]
      if (target === null) return []
      const eaten = food.value?.[key] ?? 0
      return [{ label, text: `${formatNutrient(key, eaten)} / ${formatNutrient(key, target)} ${unit}`, percent: goalPercent(eaten, target) }]
    }),
  )
  /** Read by the app's step session. */
  const steps = computed(() => {
    const target = goals.targets.stepsPerDay
    return target === null
      ? null
      : { label: 'Steps today', text: `${formatNumber(counter.todaySteps)} / ${formatNumber(target)}`, percent: goalPercent(counter.todaySteps, target) }
  })
  return { status, error, load, workouts, food, week, steps, nutrients }
}
