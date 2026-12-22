import type { ChartPoint, ChartText } from '@/lib/charts'
import { MAX_ESTIMATE_REPS, estimateOneRepMax, type OneRepMaxFormula } from '@/lib/oneRepMax'
import { displayWeight, formatDistance, formatPlain, formatWeight, fromMetres, parseDecimal, toKilograms, toMetres } from '@/lib/units'
import type { UnitSettings } from '@/lib/workout'
import type { Best, ExerciseBests, ExerciseGoalMetric, ProgressSet } from '@/types/insights'
import type { ExerciseType } from '@/types/training'
import { formatDuration, parseDuration } from '@/utils/time'

/** Speed is stored in metres per second and pace in seconds per metre. */
export type Metric = ExerciseGoalMetric | 'speed' | 'pace'

export const METRIC_LABEL: Record<Metric, string> = {
  estimated_1rm: 'Estimated 1RM',
  weight: 'Heaviest weight',
  volume: 'Workout volume',
  reps: 'Most reps',
  distance: 'Longest distance',
  time: 'Longest time',
  speed: 'Top speed',
  pace: 'Fastest pace',
}

export const TYPE_METRICS: Record<ExerciseType, readonly Metric[]> = {
  weight_reps: ['estimated_1rm', 'weight', 'volume', 'reps'],
  reps: ['reps'],
  distance_time: ['distance', 'time', 'speed', 'pace'],
  time: ['time'],
}

export const isGoalMetric = (m: Metric): m is ExerciseGoalMetric => m !== 'speed' && m !== 'pace'
export const goalMetrics = (type: ExerciseType) => TYPE_METRICS[type].filter(isGoalMetric)

/** Round times for axis lines, in seconds. */
const TIME_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 18_000, 36_000]

export interface MetricText extends ChartText {
  /** For a goal's field: no unit. */
  format: (value: number) => string
  parse: (text: string) => number | null
  /** For the field's label. */
  unit: string
}

/** How a metric is drawn, written and typed in the chosen units. */
export function metricText(metric: Metric, { weightUnit, distanceUnit, locale }: UnitSettings): MetricText {
  const round = (value: number) => Math.round(value * 100) / 100
  const number = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)
  /** Nothing below 0.01 is accepted, because it would be shown as 0. */
  const typed = (text: string, convert: (value: number) => number, max: number) => {
    const value = parseDecimal(text)
    return value !== null && value >= 0.01 && convert(value) <= max ? convert(value) : null
  }
  switch (metric) {
    case 'estimated_1rm':
    case 'weight':
    case 'volume':
      return {
        unit: weightUnit,
        shown: (kg) => displayWeight(kg, weightUnit),
        text: (kg) => formatWeight(kg, weightUnit, locale),
        format: (kg) => formatPlain(displayWeight(kg, weightUnit), locale),
        parse: (text) => typed(text, (v) => toKilograms(v, weightUnit), metric === 'volume' ? 1_000_000 : 2000),
      }
    case 'reps':
      return {
        unit: 'reps',
        shown: (v) => v,
        text: (v) => `${number(v)} ${v === 1 ? 'rep' : 'reps'}`,
        format: (v) => formatPlain(v, locale),
        parse: (text) => (/^\d{1,4}$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null),
      }
    case 'distance':
      return {
        unit: distanceUnit,
        shown: (m) => round(fromMetres(m, distanceUnit)),
        text: (m) => formatDistance(m, distanceUnit, locale),
        format: (m) => formatPlain(fromMetres(m, distanceUnit), locale),
        parse: (text) => typed(text, (v) => toMetres(v, distanceUnit), 1_000_000),
      }
    case 'time':
      return {
        unit: 'min:s',
        shown: (s) => s,
        text: formatDuration,
        axis: formatDuration,
        steps: TIME_STEPS,
        format: formatDuration,
        parse: (text) => {
          const seconds = parseDuration(text)
          return seconds && seconds <= 604_800 ? seconds : null
        },
      }
    case 'speed': {
      const unit = distanceUnit === 'km' ? 'km/h' : 'mph'
      const shown = (v: number) => round(fromMetres(v * 3600, distanceUnit))
      return { unit, shown, text: (v) => `${number(shown(v))} ${unit}`, format: (v) => formatPlain(shown(v), locale), parse: () => null }
    }
    case 'pace': {
      const shown = (v: number) => Math.round(toMetres(1, distanceUnit) * v)
      return {
        unit: `min/${distanceUnit}`,
        shown,
        text: (v) => `${formatDuration(shown(v))} /${distanceUnit}`,
        axis: formatDuration,
        steps: TIME_STEPS,
        format: (v) => formatDuration(shown(v)),
        parse: () => null,
      }
    }
  }
}

/** One set's value, or null when it has none. */
function setValue(s: ProgressSet, metric: Metric, formula: OneRepMaxFormula): number | null {
  const [weight, reps, distance, time] = [s.weightKg ?? 0, s.reps ?? 0, s.distanceM ?? 0, s.durationSeconds ?? 0]
  const value = {
    estimated_1rm: () => (reps >= 1 && reps <= MAX_ESTIMATE_REPS ? estimateOneRepMax(weight, reps, formula) : 0),
    weight: () => weight,
    volume: () => weight * reps,
    reps: () => reps,
    distance: () => distance,
    time: () => time,
    speed: () => (time ? distance / time : 0),
    pace: () => (distance ? time / distance : 0),
  }[metric]()
  return value > 0 ? value : null
}

/** The best value of each day, oldest first. Volume is added up over a workout, and less is better only for pace. */
export function dayBests(sets: ProgressSet[], metric: Metric, formula: OneRepMaxFormula): ChartPoint[] {
  const better = (a: number, b: number) => (metric === 'pace' ? Math.min(a, b) : Math.max(a, b))
  const workouts = new Map<number, ChartPoint>()
  for (const s of sets) {
    const value = setValue(s, metric, formula)
    if (value === null) continue
    const w = workouts.get(s.workoutId)
    if (!w) workouts.set(s.workoutId, { date: s.date, value })
    else w.value = metric === 'volume' ? w.value + value : better(w.value, value)
  }
  const days = new Map<string, ChartPoint>()
  for (const w of workouts.values()) {
    const day = days.get(w.date)
    if (day) day.value = better(day.value, w.value)
    else days.set(w.date, w)
  }
  return [...days.values()]
}

/** The best ever, and when it was reached first. */
export function bestOf(b: ExerciseBests, metric: Metric, formula: OneRepMaxFormula): Best | null {
  if (metric === 'pace') return b.speed && { ...b.speed, value: 1 / b.speed.value }
  if (metric !== 'estimated_1rm') return b[metric]
  let best: Best | null = null
  for (const { reps, value: weight, date, workoutId } of b.repBests) {
    if (reps > MAX_ESTIMATE_REPS) continue
    const value = estimateOneRepMax(weight, reps, formula)
    if (!best || value > best.value || (value === best.value && date < best.date)) best = { value, date, workoutId }
  }
  return best
}

/** The heaviest weight for at least 1, 2, … reps, up to 15 or the most ever done. */
export function repRecords(b: ExerciseBests): { reps: number; best: Best }[] {
  const rows: { reps: number; best: Best }[] = []
  let best: Best | null = null
  for (let reps = MAX_ESTIMATE_REPS + 1; reps >= 1; reps--) {
    const exact = b.repBests.find((r) => r.reps === reps)
    if (exact && (!best || exact.value > best.value || (exact.value === best.value && exact.date < best.date))) best = exact
    if (best && reps <= MAX_ESTIMATE_REPS) rows.unshift({ reps, best })
  }
  return rows
}

/** How much of a goal is reached, from 0 to 100. Rounded down, so 100 means reached. */
export const goalPercent = (value: number, target: number) => Math.min(100, Math.floor((value / target) * 100 + 1e-9))
