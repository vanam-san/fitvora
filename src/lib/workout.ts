import type { AppSettings } from '@/config/settings'
import { dayToDate } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { formatDistance, formatWeight } from '@/lib/units'
import type { ExerciseType, Workout, WorkoutRecord, WorkoutSet } from '@/types/training'
import { formatDuration } from '@/utils/time'

export type UnitSettings = Pick<AppSettings, 'weightUnit' | 'distanceUnit' | 'locale'>
type SetValues = Pick<WorkoutSet, 'weightKg' | 'reps' | 'distanceM' | 'durationSeconds'>

export const emptySet = (): WorkoutSet => ({ weightKg: null, reps: null, distanceM: null, durationSeconds: null, done: false, notes: '' })

/** A set counts only with a result; the weight may stay empty. The Rust side checks the same. */
export const hasResult = (s: SetValues) => !!s.reps || !!s.distanceM || !!s.durationSeconds

/** What to fill in before the set can be marked done. */
export const MISSING_RESULT: Record<ExerciseType, string> = {
  weight_reps: 'Enter the reps first',
  reps: 'Enter the reps first',
  distance_time: 'Enter the distance or the time first',
  time: 'Enter the time first',
}

/** `60 kg × 8`, `8 reps`, `5 km in 25:00` or `1:30`. */
export function formatSet(s: SetValues, units: UnitSettings): string {
  if (s.reps !== null) {
    return s.weightKg ? `${formatWeight(s.weightKg, units.weightUnit, units.locale)} × ${s.reps}` : `${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}`
  }
  const time = s.durationSeconds ? formatDuration(s.durationSeconds) : ''
  const distance = s.distanceM ? formatDistance(s.distanceM, units.distanceUnit, units.locale) : ''
  if (distance && time) return `${distance} in ${time}`
  return distance || time || (s.weightKg ? formatWeight(s.weightKg, units.weightUnit, units.locale) : '–')
}

export function formatRecord(r: WorkoutRecord, units: UnitSettings): string {
  switch (r.exerciseType) {
    case 'weight_reps':
      return formatWeight(r.value, units.weightUnit, units.locale)
    case 'reps':
      return `${r.value} ${r.value === 1 ? 'rep' : 'reps'}`
    case 'distance_time':
      return formatDistance(r.value, units.distanceUnit, units.locale)
    case 'time':
      return formatDuration(r.value)
  }
}

export const RECORD_LABEL: Record<ExerciseType, string> = {
  weight_reps: 'Heaviest weight',
  reps: 'Most reps',
  distance_time: 'Longest distance',
  time: 'Longest time',
}

/** Totals of the done sets. */
export function workoutTotals(exercises: { sets: WorkoutSet[] }[]) {
  const done = exercises.flatMap((e) => e.sets).filter((s) => s.done)
  const sum = (value: (s: WorkoutSet) => number) => done.reduce((total, s) => total + value(s), 0)
  return { sets: done.length, volumeKg: sum((s) => (s.weightKg ?? 0) * (s.reps ?? 0)), distanceM: sum((s) => s.distanceM ?? 0) }
}

/** Milliseconds on the workout clock at `now`. */
export const elapsedAt = (w: Pick<Workout, 'elapsedMs' | 'resumedAtMs'>, now: number) =>
  w.elapsedMs + (w.resumedAtMs === null ? 0 : Math.max(0, now - w.resumedAtMs))

/** The workout as plain text for another app. Notes are private and stay out. */
export function shareText(w: Workout, units: UnitSettings): string {
  const planned = w.status === 'planned'
  const { sets, volumeKg } = workoutTotals(w.exercises)
  const facts = [
    formatDay(dayToDate(w.date)),
    ...(planned ? ['Planned'] : [formatDuration(w.elapsedMs / 1000), `${sets} ${sets === 1 ? 'set' : 'sets'}`]),
    ...(volumeKg ? [formatWeight(volumeKg, units.weightUnit, units.locale)] : []),
  ]
  const exercises = w.exercises.flatMap((e) => {
    const shown = planned ? e.sets : e.sets.filter((s) => s.done)
    return shown.length || planned ? [`${e.name}\n${shown.map((s, i) => `${i + 1}. ${formatSet(s, units)}`).join('\n')}`.trimEnd()] : []
  })
  return [`${w.name}\n${facts.join(' · ')}`, ...exercises].join('\n\n')
}
