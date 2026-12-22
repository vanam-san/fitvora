import { describe, expect, it } from 'vitest'
import { dayToDate, localDay } from '@/lib/dates'
import { filterExercises, groupByCategory } from '@/lib/exercises'
import { moved } from '@/lib/order'
import { addExercises, fromDraft, toDraft } from '@/lib/routineDraft'
import { moveItem, removeItem } from '@/lib/superset'
import type { Exercise, RoutineExercise } from '@/types/training'

const exercise = (id: number, change: Partial<Exercise> = {}): Exercise => ({
  id, name: `Exercise ${id}`, categoryId: 1, exerciseType: 'weight_reps', primaryMuscle: '', secondaryMuscles: '',
  equipment: '', instructions: '', favourite: false, builtIn: true, ...change,
})
const item = (exerciseId: number, supersetGroup: number | null = null): RoutineExercise => ({
  exerciseId, supersetGroup, plannedSets: 3, plannedReps: 8, restSeconds: null, notes: '',
})
/** Exercise ids with supersets in brackets, such as `1 [2 3]`. */
const shape = (items: RoutineExercise[]) =>
  items
    .map((e, i) => {
      const same = (o?: RoutineExercise) => e.supersetGroup !== null && o?.supersetGroup === e.supersetGroup
      return `${same(items[i - 1]) || e.supersetGroup === null ? '' : '['}${e.exerciseId}${same(items[i + 1]) || e.supersetGroup === null ? '' : ']'}`
    })
    .join(' ')

describe('routine draft', () => {
  const saved = [item(1), item(2, 1), item(3, 1), item(4, 1), item(5, 2), item(6, 2)]

  it('keeps a saved routine unchanged', () => {
    expect(fromDraft(toDraft(saved))).toEqual(saved)
    expect(fromDraft(toDraft([]))).toEqual([])
  })

  it('moves exercises without tearing supersets apart', () => {
    expect(shape(fromDraft(moveItem(toDraft(saved), 0, 1)))).toBe('2 [1 3 4] [5 6]')
    expect(shape(fromDraft(moveItem(toDraft(saved), 0, -1)))).toBe('1 [2 3 4] [5 6]')
  })

  it('removes exercises and drops a superset of one', () => {
    const without = (i: number) => shape(fromDraft(removeItem(toDraft(saved), i)))
    expect(without(0)).toBe('[2 3 4] [5 6]')
    expect(without(1)).toBe('1 [3 4] [5 6]')
    expect(without(2)).toBe('1 [2 4] [5 6]')
    expect(without(3)).toBe('1 [2 3] [5 6]')
    expect(without(5)).toBe('1 [2 3 4] 5')
    expect(fromDraft(removeItem(toDraft([item(1)]), 0))).toEqual([])
  })

  it('adds exercises unlinked, with reps only where the type has them', () => {
    const next = fromDraft(addExercises(toDraft([item(1, 1), item(2, 1)]), [exercise(7), exercise(8, { exerciseType: 'time' })]))
    expect(shape(next)).toBe('[1 2] 7 8')
    expect(next.map((e) => e.plannedReps)).toEqual([8, 8, 10, null])
  })
})

describe('exercise library', () => {
  const list = [
    exercise(1, { name: 'Push-Up', favourite: true }),
    exercise(2, { name: 'Développé couché', categoryId: 2, equipment: 'Barbell' }),
    exercise(3, { name: 'Plank', categoryId: null }),
  ]
  const ids = (e: Exercise[]) => e.map((x) => x.id)

  it('searches every word, ignoring case, accents and punctuation', () => {
    expect(ids(filterExercises(list, 'all', 'push up'))).toEqual([1])
    expect(ids(filterExercises(list, 'all', ' BARBELL developpe '))).toEqual([2])
    expect(ids(filterExercises(list, 'all', ''))).toEqual([1, 2, 3])
    expect(ids(filterExercises(list, 'favourites', ''))).toEqual([1])
    expect(ids(filterExercises(list, 2, 'push'))).toEqual([])
  })

  it('groups in category order with uncategorised last', () => {
    const categories = [{ id: 2, name: 'B', colour: '#000000' }, { id: 1, name: 'A', colour: '#000000' }, { id: 9, name: 'Empty', colour: '#000000' }]
    expect(groupByCategory(list, categories).map((g) => [g.category?.name, ids(g.exercises)])).toEqual([['B', [2]], ['A', [1]], [undefined, [3]]])
  })
})

it('moves one place and stops at the ends', () => {
  expect(moved([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
  expect(moved([1, 2, 3], 2, 1)).toEqual([1, 2, 3])
  expect(moved([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
})

it('converts local days without shifting them', () => {
  for (const day of ['2026-12-31', '2027-01-01', '2028-02-29']) expect(localDay(dayToDate(day))).toBe(day)
  expect(localDay(new Date(2027, 0, 4, 23, 59))).toBe('2027-01-04')
})
