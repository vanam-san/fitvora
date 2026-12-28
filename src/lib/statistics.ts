import { addDays, dayToDate, localDay } from '@/lib/dates'
import { formatDate, formatDay } from '@/lib/format'
import { daysBetween } from '@/lib/history'
import { NUTRIENTS } from '@/lib/nutrition'
import type { FoodDay, TrainingDay, TrainingTotals } from '@/types/insights'
import type { Nutrients } from '@/types/nutrition'

export const PERIODS = [
  { value: 'workout', label: 'Workout' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
  { value: 'custom', label: 'Dates' },
] as const
export type Period = (typeof PERIODS)[number]['value']
export type CalendarPeriod = 'week' | 'month' | 'year'

export interface DayRange {
  from: string
  to: string
}

export function weekOf(day: string, weekStartsOn: 0 | 1): DayRange {
  const from = addDays(day, -((dayToDate(day).getDay() - weekStartsOn + 7) % 7))
  return { from, to: addDays(from, 6) }
}

/** The week, month or year that `day` is in, or the one `shift` later or earlier. */
export function periodRange(period: CalendarPeriod, day: string, weekStartsOn: 0 | 1, shift = 0): DayRange {
  if (period === 'week') return weekOf(addDays(day, shift * 7), weekStartsOn)
  const d = dayToDate(day)
  const [year, month] = [d.getFullYear(), d.getMonth()]
  return period === 'month'
    ? { from: localDay(new Date(year, month + shift, 1)), to: localDay(new Date(year, month + shift + 1, 0)) }
    : { from: localDay(new Date(year + shift, 0, 1)), to: localDay(new Date(year + shift, 11, 31)) }
}

export const rangeText = ({ from, to }: DayRange) =>
  from === to ? formatDate(dayToDate(from)) : `${formatDate(dayToDate(from))} – ${formatDate(dayToDate(to))}`

export function periodText(period: CalendarPeriod, range: DayRange): string {
  if (period === 'week') return rangeText(range)
  return formatDate(dayToDate(range.from), period === 'month' ? { month: 'long', year: 'numeric' } : { year: 'numeric' })
}

export interface Bucket extends DayRange {
  /** Short text under a bar. */
  label: string
  name: string
}

/** Parts of a range for a chart: days up to a month, weeks up to half a year, else months. */
export function buckets({ from, to }: DayRange, weekStartsOn: 0 | 1): Bucket[] {
  const days = daysBetween(from, to)
  const unit = days <= 31 ? 'day' : days <= 184 ? 'week' : 'month'
  const list: Bucket[] = []
  for (let day = from; day <= to; ) {
    const whole = unit === 'day' ? { from: day, to: day } : periodRange(unit, day, weekStartsOn)
    // The first and last part may be cut off by the range.
    const end = whole.to < to ? whole.to : to
    const date = dayToDate(day)
    const [label, name] =
      unit === 'day'
        ? [formatDate(date, days <= 7 ? { weekday: 'short' } : { day: 'numeric' }), formatDay(date)]
        : unit === 'week'
          ? [formatDate(date, { month: 'short', day: 'numeric' }), rangeText({ from: day, to: end })]
          : [formatDate(date, days <= 366 ? { month: 'short' } : { month: 'short', year: '2-digit' }), formatDate(date, { month: 'long', year: 'numeric' })]
    list.push({ from: day, to: end, label, name })
    day = addDays(end, 1)
  }
  return list
}

const inside = <T extends { date: string }>(days: T[], { from, to }: DayRange) => days.filter((d) => d.date >= from && d.date <= to)

export function sumTraining(days: TrainingTotals[]): TrainingTotals {
  const total: TrainingTotals = { workouts: 0, elapsedMs: 0, sets: 0, reps: 0, volumeKg: 0, distanceM: 0 }
  for (const d of days) for (const key of Object.keys(total) as (keyof TrainingTotals)[]) total[key] += d[key]
  return total
}

/** One value for each part of the range. */
export const perBucket = <T extends { date: string }>(parts: Bucket[], days: T[], value: (days: T[]) => number) =>
  parts.map((b) => ({ label: b.label, name: b.name, value: value(inside(days, b)) }))

export const trainingValue = (key: keyof TrainingTotals) => (days: TrainingDay[]) => sumTraining(days)[key]

/** The mean of the days with food; days without any were not logged, not fasted. */
export function averageFood(days: FoodDay[]): Nutrients {
  const mean: Nutrients = { calories: 0, protein: 0, carbohydrates: 0, fat: 0, fibre: 0 }
  for (const { key } of NUTRIENTS) mean[key] = days.length ? days.reduce((sum, d) => sum + d[key], 0) / days.length : 0
  return mean
}

/** Time in words that stay short: `45 min` or `12 h 5 min`. */
export function hoursText(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `${minutes} min`
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`
}
