import { lineChart, type ChartColours } from '@/lib/charts'
import { addDays } from '@/lib/dates'
import { displayWeight, formatPlain, parseDecimal, toKilograms, type WeightUnit } from '@/lib/units'
import type { GoalDirection, MeasuredValue, MeasurementType } from '@/types/body'

export const GOAL_DIRECTIONS = [
  { value: 'increase', label: 'Go up' },
  { value: 'decrease', label: 'Go down' },
  { value: 'reach', label: 'Reach' },
] as const satisfies readonly { value: GoalDirection; label: string }[]

export const CHART_RANGES = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'all', label: 'All' },
] as const
export type ChartRange = (typeof CHART_RANGES)[number]['value']

/** Turns stored values of one measurement into text and back. Kilograms use the chosen unit. */
export interface MeasureText {
  unit: string
  /** The number as it is shown, without conversion noise. */
  shown: (value: number) => number
  /** For a field: no unit. */
  format: (value: number) => string
  parse: (text: string) => number | null
  /** With the unit. */
  text: (value: number) => string
  /** How far two values are apart, with the unit. */
  distance: (from: number, to: number) => string
  /** A difference with its sign and unit. */
  change: (from: number, to: number) => string
}

export function measureText(storedUnit: string, weightUnit: WeightUnit, locale: string): MeasureText {
  const isWeight = storedUnit === 'kg'
  const unit = isWeight ? weightUnit : storedUnit
  const shown = (value: number) => (isWeight ? displayWeight(value, weightUnit) : Math.round(value * 100) / 100)
  const withUnit = (text: string) => (unit === '%' ? `${text}%` : `${text} ${unit}`)
  const number = (value: number, options: Intl.NumberFormatOptions = {}) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2, ...options }).format(value)
  return {
    unit,
    shown,
    format: (value) => formatPlain(shown(value), locale),
    parse: (text) => {
      const typed = parseDecimal(text)
      if (typed === null) return null
      if (!isWeight) return typed <= (storedUnit === '%' ? 100 : 100_000) ? typed : null
      const kg = toKilograms(typed, weightUnit)
      return typed >= 0.01 && kg <= 2000 ? kg : null
    },
    text: (value) => withUnit(number(shown(value))),
    // Differences are of what is shown, so they match the two numbers a person sees.
    distance: (from, to) => withUnit(number(Math.abs(shown(to) - shown(from)))),
    change: (from, to) => withUnit(number(shown(to) - shown(from), { signDisplay: 'exceptZero' })),
  }
}

/** One line about the goal, such as `Goal: 75 kg · 2.5 kg to go`; null without a goal. */
export function goalText({ goal, latest }: Pick<MeasurementType, 'goal' | 'latest'>, m: MeasureText): string | null {
  if (!goal) return null
  if (goal.target === null) return goal.direction === 'increase' ? 'Goal: go up' : 'Goal: go down'
  const text = `Goal: ${m.text(goal.target)}`
  if (!latest) return text
  const missing = m.shown(goal.target) - m.shown(latest.value)
  const reached = goal.direction === 'increase' ? missing <= 0 : goal.direction === 'decrease' ? missing >= 0 : missing === 0
  return reached ? `${text} · reached` : `${text} · ${m.distance(latest.value, goal.target)} to go`
}

/** The values to draw, oldest first: the last one logged for each day in the range. */
export function chartPoints(entries: readonly MeasuredValue[], range: ChartRange, today: string): MeasuredValue[] {
  const from = range === 'all' ? '' : addDays(today, 1 - Number(range))
  const byDay = new Map<string, MeasuredValue>()
  // Entries come newest first, so the first one of a day is the last one logged.
  for (const e of entries) if (e.date >= from && !byDay.has(e.date)) byDay.set(e.date, e)
  return [...byDay.values()].reverse()
}

/** A line over time, with a dashed line at the goal's target. */
export const measurementChart = (points: MeasuredValue[], target: number | null, m: MeasureText, colours: ChartColours) => lineChart(points, m, colours, { target })
