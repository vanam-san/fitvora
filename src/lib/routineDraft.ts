import { hasReps } from '@/lib/exercises'
import { moved } from '@/lib/order'
import type { Exercise, RoutineExercise } from '@/types/training'

/**
 * A routine being edited. Supersets are kept as links between neighbours: `links[i]` joins
 * item `i` with the next one, so moving an exercise never tears a superset apart.
 */
export interface DraftItem extends Omit<RoutineExercise, 'supersetGroup'> {
  /** Stable key for the list. */
  key: number
}

export interface RoutineDraft {
  items: DraftItem[]
  /** One entry for each pair of neighbours. */
  links: boolean[]
}

let nextKey = 1

export function toDraft(exercises: RoutineExercise[]): RoutineDraft {
  return {
    items: exercises.map(({ supersetGroup: _, ...e }) => ({ ...e, key: nextKey++ })),
    links: exercises.slice(1).map((e, i) => e.supersetGroup !== null && e.supersetGroup === exercises[i]!.supersetGroup),
  }
}

export function fromDraft({ items, links }: RoutineDraft): RoutineExercise[] {
  let group = 0
  return items.map(({ key: _, ...e }, i) => {
    const before = i > 0 && links[i - 1]
    const after = i < links.length && links[i]
    if (after && !before) group++
    return { ...e, supersetGroup: before || after ? group : null }
  })
}

export function addExercises(draft: RoutineDraft, exercises: Exercise[]): RoutineDraft {
  const added = exercises.map((e) => ({
    key: nextKey++,
    exerciseId: e.id,
    plannedSets: 3,
    plannedReps: hasReps(e.exerciseType) ? 10 : null,
    restSeconds: null,
    notes: '',
  }))
  const items = [...draft.items, ...added]
  return { items, links: Array.from({ length: Math.max(0, items.length - 1) }, (_, i) => draft.links[i] ?? false) }
}

export function moveItem(draft: RoutineDraft, index: number, by: -1 | 1): RoutineDraft {
  return { ...draft, items: moved(draft.items, index, by) }
}

export function removeItem({ items, links }: RoutineDraft, index: number): RoutineDraft {
  // The neighbours stay linked only when the removed exercise linked them.
  const joined = !!links[index - 1] && !!links[index]
  const rest = links.filter((_, i) => i !== index - 1 && i !== index)
  if (index > 0 && index < items.length - 1) rest.splice(index - 1, 0, joined)
  return { items: items.filter((_, i) => i !== index), links: rest }
}

/** The exercise is part of a superset and another one of it follows. */
export const linkedToNext = (draft: RoutineDraft, index: number) => !!draft.links[index]
export const linkedToPrevious = (draft: RoutineDraft, index: number) => index > 0 && !!draft.links[index - 1]
