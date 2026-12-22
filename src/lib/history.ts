import { dayToDate, localDay } from '@/lib/dates'
import type { PlanDate, WorkoutSummary } from '@/types/training'

const GRID_DAYS = 42

/** The six weeks a month is shown in: its first and last day as `YYYY-MM-DD`. */
export function monthGrid(month: string, weekStartsOn: 0 | 1): { from: string; to: string } {
  const first = dayToDate(`${month}-01`)
  const before = (first.getDay() - weekStartsOn + 7) % 7
  const day = (n: number) => localDay(new Date(first.getFullYear(), first.getMonth(), n))
  return { from: day(1 - before), to: day(GRID_DAYS - before) }
}

/** Days from `from` to `to`, both included. Rounding takes care of clock changes. */
export const daysBetween = (from: string, to: string) => Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / 86_400_000) + 1

/** `value` when it is a real `YYYY-MM-DD` day. */
export function parseDay(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && localDay(dayToDate(value)) === value ? value : null
}

/** Training days of the weekly plan whose routine is not logged or planned on that date yet. */
export function openPlanDays(plan: PlanDate[], workouts: WorkoutSummary[]): PlanDate[] {
  const taken = new Set(workouts.map((w) => `${w.date} ${w.routineId}`))
  return plan.filter((d) => d.routineId !== null && !taken.has(`${d.date} ${d.routineId}`))
}

/** Workouts under their month (`YYYY-MM`), in the order they come in. */
export function groupByMonth(workouts: WorkoutSummary[]): { month: string; workouts: WorkoutSummary[] }[] {
  const groups = new Map<string, WorkoutSummary[]>()
  for (const w of workouts) {
    const month = w.date.slice(0, 7)
    groups.set(month, [...(groups.get(month) ?? []), w])
  }
  return [...groups].map(([month, list]) => ({ month, workouts: list }))
}
