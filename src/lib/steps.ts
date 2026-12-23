import { addDays } from '@/lib/dates'
import type { Profile } from '@/types/profile'
import type { StepDay } from '@/types/steps'

/** Used when the height is not known. */
const USUAL_HEIGHT_CM = 170
/** Length of a walking step as a part of the height. */
const STEP_LENGTH = { female: 0.413, male: 0.415 } as const
/** Kilocalories for each kilogram and kilometre walked, on top of the calories at rest. */
const WALKING_KCAL = 0.5

export function stepDistance(steps: number, profile: Pick<Profile, 'heightCm' | 'sex'>): number {
  return (steps * (profile.heightCm ?? USUAL_HEIGHT_CM) * STEP_LENGTH[profile.sex ?? 'male']) / 100
}

export const walkingCalories = (metres: number, kg: number) => (metres / 1000) * kg * WALKING_KCAL

export interface Streak {
  current: number
  best: number
}

/** Days in a row that reached the goal. Today counts once it does, and does not break the streak before. */
export function stepStreak(days: readonly StepDay[], goal: number, today: string): Streak {
  const reached = days.filter((d) => d.steps >= goal && d.date <= today).map((d) => d.date)
  let best = 0
  let run = 0
  let previous = ''
  for (const day of reached) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1
    best = Math.max(best, run)
    previous = day
  }
  return { best, current: previous === today || previous === addDays(today, -1) ? run : 0 }
}

/** The mean of the days with steps; other days were not counted. */
export function averageSteps(days: readonly StepDay[]): number {
  const counted = days.filter((d) => d.steps > 0)
  return counted.length ? Math.round(counted.reduce((sum, d) => sum + d.steps, 0) / counted.length) : 0
}

export const MILESTONES = [10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000] as const

export interface Milestone {
  steps: number
  /** The day it was reached; null is still ahead. */
  date: string | null
}

export function milestones(days: readonly StepDay[]): { total: number; list: Milestone[] } {
  const list: Milestone[] = MILESTONES.map((steps) => ({ steps, date: null }))
  let total = 0
  for (const day of days) {
    total += day.steps
    for (const m of list) if (!m.date && total >= m.steps) m.date = day.date
  }
  return { total, list }
}
