import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@/config/settings'
import { supersetRange } from '@/lib/superset'
import { parseDecimal } from '@/lib/units'
import { elapsedAt, emptySet, formatRecord, formatSet, hasResult, shareText, workoutTotals } from '@/lib/workout'
import type { Workout, WorkoutSet } from '@/types/training'
import { parseDuration } from '@/utils/time'

const set = (change: Partial<WorkoutSet>): WorkoutSet => ({ ...emptySet(), done: true, ...change })
const metric = DEFAULT_SETTINGS
const imperial = { ...DEFAULT_SETTINGS, weightUnit: 'lb', distanceUnit: 'mi' } as const

describe('typed values', () => {
  it('reads a time from its last digits, with or without colons', () => {
    const read = (texts: string[]) => texts.map(parseDuration)
    expect(read(['45', '90', '130', '1:30', '2500', '10500', '1:05:00'])).toEqual([45, 90, 90, 90, 1500, 3900, 3900])
    expect(read(['', 'abc', '1:', '-5', '1.5'])).toEqual([null, null, null, null, null])
  })

  it('reads decimals with a comma or a point', () => {
    expect(['62.5', '62,5', '.5', '60.', ' 60 '].map(parseDecimal)).toEqual([62.5, 62.5, 0.5, 60, 60])
    expect(['', '-5', '1,000.5', '1e3', 'x'].map(parseDecimal)).toEqual([null, null, null, null, null])
  })
})

describe('sets', () => {
  it('are written by type in the chosen units', () => {
    expect(formatSet(set({ weightKg: 60, reps: 8 }), metric)).toBe('60 kg × 8')
    expect(formatSet(set({ weightKg: 45.359237, reps: 5 }), imperial)).toBe('100 lb × 5')
    expect(formatSet(set({ reps: 1 }), metric)).toBe('1 rep')
    expect(formatSet(set({ distanceM: 5000, durationSeconds: 1500 }), metric)).toBe('5 km in 25:00')
    expect(formatSet(set({ durationSeconds: 90 }), metric)).toBe('1:30')
    expect(formatSet(emptySet(), metric)).toBe('–')
  })

  it('count only with a result', () => {
    expect(hasResult(set({ weightKg: 60 }))).toBe(false)
    expect(hasResult(set({ reps: 0 }))).toBe(false)
    expect(hasResult(set({ durationSeconds: 5 }))).toBe(true)
  })

  it('add up only when done', () => {
    const sets = [set({ weightKg: 60, reps: 10 }), set({ weightKg: 100, reps: 10, done: false }), set({ distanceM: 400 })]
    expect(workoutTotals([{ sets }])).toEqual({ sets: 2, volumeKg: 600, distanceM: 400 })
  })
})

it('writes records in the unit of the type', () => {
  expect(formatRecord({ exerciseName: '', exerciseType: 'weight_reps', value: 45.359237 }, imperial)).toBe('100 lb')
  expect(formatRecord({ exerciseName: '', exerciseType: 'time', value: 65 }, metric)).toBe('1:05')
})

it('counts the clock only while it runs', () => {
  expect(elapsedAt({ elapsedMs: 5000, resumedAtMs: 1000 }, 4000)).toBe(8000)
  expect(elapsedAt({ elapsedMs: 5000, resumedAtMs: null }, 4000)).toBe(5000)
  expect(elapsedAt({ elapsedMs: 5000, resumedAtMs: 9000 }, 4000)).toBe(5000)
})

it('finds the superset around an exercise', () => {
  const list = { items: [1, 2, 3, 4], links: [false, true, true] }
  expect(supersetRange(list, 0)).toEqual([0, 0])
  expect(supersetRange(list, 2)).toEqual([1, 3])
})

it('shares done sets without the private notes', () => {
  const workout: Workout = {
    id: 1, name: 'Push', routineId: null, date: '2027-01-04', status: 'completed', notes: 'Slept badly', startedAtMs: 1,
    completedAtMs: 2, elapsedMs: 2_700_000, resumedAtMs: null, restEndsAtMs: null,
    exercises: [
      { id: 1, exerciseId: 1, name: 'Bench', exerciseType: 'weight_reps', supersetGroup: null, restSeconds: null, notes: 'Elbows', sets: [set({ weightKg: 60, reps: 8, notes: 'Hard' }), set({ weightKg: 70, reps: 1, done: false })] },
      { id: 2, exerciseId: 2, name: 'Dip', exerciseType: 'reps', supersetGroup: null, restSeconds: null, notes: '', sets: [set({ reps: 5, done: false })] },
    ],
  }
  expect(shareText(workout, metric)).toBe('Push\nMon, Jan 4 · 45:00 · 1 set · 480 kg\n\nBench\n1. 60 kg × 8')
  expect(shareText({ ...workout, status: 'planned' }, metric)).toContain('Dip\n1. 5 reps')
})
