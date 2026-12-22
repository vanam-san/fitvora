import { hasReps } from '@/lib/exercises'
import { appendItems, groupsOf, linksOf, type Linked } from '@/lib/superset'
import type { Exercise, RoutineExercise } from '@/types/training'

export interface DraftItem extends Omit<RoutineExercise, 'supersetGroup'> {
  /** Stable key for the list. */
  key: number
}

/** A routine being edited. */
export type RoutineDraft = Linked<DraftItem>

let nextKey = 1

export function toDraft(exercises: RoutineExercise[]): RoutineDraft {
  return {
    items: exercises.map(({ supersetGroup: _, ...e }) => ({ ...e, key: nextKey++ })),
    links: linksOf(exercises),
  }
}

export function fromDraft(draft: RoutineDraft): RoutineExercise[] {
  const groups = groupsOf(draft)
  return draft.items.map(({ key: _, ...e }, i) => ({ ...e, supersetGroup: groups[i]! }))
}

export function addExercises(draft: RoutineDraft, exercises: Exercise[]): RoutineDraft {
  return appendItems(
    draft,
    exercises.map((e) => ({
      key: nextKey++,
      exerciseId: e.id,
      plannedSets: 3,
      plannedReps: hasReps(e.exerciseType) ? 10 : null,
      restSeconds: null,
      notes: '',
    })),
  )
}
