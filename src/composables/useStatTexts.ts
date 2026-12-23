import { computed } from 'vue'
import type { ChartText } from '@/lib/charts'
import type { TrainingMeasure } from '@/lib/dashboard'
import { formatNumber } from '@/lib/format'
import { NUTRIENTS, formatNutrient } from '@/lib/nutrition'
import { hoursText } from '@/lib/statistics'
import { displayWeight, formatWeight } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'
import type { Nutrients } from '@/types/nutrition'

const count = (one: string, many: string): ChartText => ({ shown: (v) => v, text: (v) => `${formatNumber(v)} ${v === 1 ? one : many}` })

/** How totals are drawn and written, for Statistics and the dashboards. */
export function useStatTexts() {
  const prefs = useSettingsStore()
  const training = computed<Record<TrainingMeasure, ChartText>>(() => ({
    workouts: count('workout', 'workouts'),
    elapsedMs: { shown: (ms) => Math.round(ms / 60_000), text: hoursText, axis: (min) => hoursText(min * 60_000), steps: [1, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 3000, 6000] },
    volumeKg: { shown: (kg) => displayWeight(kg, prefs.settings.weightUnit), text: (kg) => formatWeight(kg, prefs.settings.weightUnit, prefs.locale) },
    sets: count('set', 'sets'),
  }))
  const steps = count('step', 'steps')
  const nutrient = (key: keyof Nutrients): ChartText => ({
    shown: (v) => (key === 'calories' ? Math.round(v) : Math.round(v * 10) / 10),
    text: (v) => `${formatNutrient(key, v)} ${NUTRIENTS.find((n) => n.key === key)!.unit}`,
  })
  return { training, steps, nutrient }
}
