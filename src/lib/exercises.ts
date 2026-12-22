import type { Category, Exercise, ExerciseType } from '@/types/training'

export const EXERCISE_TYPES: readonly { value: ExerciseType; label: string }[] = [
  { value: 'weight_reps', label: 'Weight and reps' },
  { value: 'reps', label: 'Reps only' },
  { value: 'distance_time', label: 'Distance and time' },
  { value: 'time', label: 'Time only' },
]

export const typeLabel = (type: ExerciseType) => EXERCISE_TYPES.find((t) => t.value === type)!.label
export const hasReps = (type: ExerciseType) => type === 'weight_reps' || type === 'reps'

/** Colours offered for categories; the starting categories use the first nine. */
export const CATEGORY_COLOURS = [
  { value: '#ef4444', label: 'Red' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#8b5cf6', label: 'Violet' },
  { value: '#ec4899', label: 'Pink' },
  { value: '#a16207', label: 'Brown' },
  { value: '#22c55e', label: 'Green' },
  { value: '#14b8a6', label: 'Teal' },
  { value: '#64748b', label: 'Grey' },
  { value: '#f97316', label: 'Orange' },
  { value: '#06b6d4', label: 'Cyan' },
  { value: '#84cc16', label: 'Lime' },
] as const

/** `all`, `favourites`, or a category id. */
export type ExerciseFilter = 'all' | 'favourites' | number

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')

/** Exercises that match the filter and contain every word of the search. */
export function filterExercises(exercises: Exercise[], filter: ExerciseFilter, search: string): Exercise[] {
  const words = plain(search).split(' ').filter(Boolean)
  return exercises.filter((e) => {
    if (filter === 'favourites' ? !e.favourite : filter !== 'all' && e.categoryId !== filter) return false
    const text = plain(`${e.name} ${e.primaryMuscle} ${e.equipment}`)
    return words.every((w) => text.includes(w))
  })
}

export interface ExerciseGroup {
  category: Category | null
  exercises: Exercise[]
}

/** Group by category in the categories' own order; uncategorised exercises come last. */
export function groupByCategory(exercises: Exercise[], categories: Category[]): ExerciseGroup[] {
  return [...categories, null]
    .map((category) => ({ category, exercises: exercises.filter((e) => e.categoryId === (category?.id ?? null)) }))
    .filter((g) => g.exercises.length)
}
