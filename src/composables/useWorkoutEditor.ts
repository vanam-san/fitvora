import { useEventListener } from '@vueuse/core'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { hasReps } from '@/lib/exercises'
import { appendItems, groupsOf, linksOf, moveItem, removeItem, type Linked } from '@/lib/superset'
import { emptySet, hasResult } from '@/lib/workout'
import { beforeClose } from '@/services/closing'
import { db, errorMessage } from '@/services/db'
import { reportError } from '@/services/errors'
import type { Exercise, LastPerformance, Workout, WorkoutExercise, WorkoutInput, WorkoutSet } from '@/types/training'

/** Short enough to lose nothing, long enough not to save every keystroke. */
const SAVE_DELAY_MS = 500

export interface SetItem extends WorkoutSet {
  key: number
}

export interface ExerciseItem extends Omit<WorkoutExercise, 'id' | 'supersetGroup' | 'sets'> {
  key: number
  /** Null until the first save. */
  id: number | null
  sets: SetItem[]
}

let nextKey = 1
const toSetItem = (s: WorkoutSet): SetItem => ({ ...s, key: nextKey++ })

/** Everything about a workout except what the user edits. */
export type WorkoutMeta = Omit<Workout, 'name' | 'notes' | 'exercises'>

/** A workout being edited. Changes are saved on their own, one save at a time. */
export function useWorkoutEditor() {
  const meta = ref<WorkoutMeta | null>(null)
  const name = ref('')
  const notes = ref('')
  const list = ref<Linked<ExerciseItem>>({ items: [], links: [] })
  /** What was done last time, by exercise id. */
  const last = shallowRef(new Map<number, LastPerformance>())
  const saveError = ref<string | null>(null)

  const input = computed<WorkoutInput>(() => {
    const groups = groupsOf(list.value)
    return {
      name: name.value,
      notes: notes.value,
      exercises: list.value.items.map((e, i) => ({
        id: e.id,
        exerciseId: e.exerciseId,
        supersetGroup: groups[i]!,
        restSeconds: e.restSeconds,
        notes: e.notes,
        sets: e.sets.map(({ key: _, ...s }) => s),
      })),
    }
  })
  /** The last saved input as JSON. */
  let saved = ''

  function set(workout: Workout | null) {
    clearTimeout(timer)
    saveError.value = null
    last.value = new Map()
    if (workout) {
      const { name: n, notes: t, exercises, ...rest } = workout
      meta.value = rest
      name.value = n
      notes.value = t
      list.value = {
        items: exercises.map(({ supersetGroup: _, sets, ...e }) => ({ ...e, key: nextKey++, sets: sets.map(toSetItem) })),
        links: linksOf(exercises),
      }
      if (rest.status !== 'completed') void loadLast(exercises.flatMap((e) => e.exerciseId ?? []))
    } else {
      meta.value = null
      list.value = { items: [], links: [] }
    }
    saved = JSON.stringify(input.value)
  }

  async function loadLast(ids: number[]) {
    const missing = [...new Set(ids)].filter((id) => !last.value.has(id))
    if (!missing.length) return
    try {
      const found = await db.workoutLast(missing)
      last.value = new Map([...last.value, ...found.map((l) => [l.exerciseId, l] as const)])
    } catch (e) {
      // Only a hint; logging goes on without it.
      reportError(e, 'Loading the last workout failed')
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let queue: Promise<boolean> = Promise.resolve(true)

  async function save(): Promise<boolean> {
    const id = meta.value?.id
    const body = JSON.stringify(input.value)
    if (id === undefined || body === saved) return true
    const items = list.value.items
    try {
      const sent: WorkoutInput = JSON.parse(body)
      const ids = await db.workoutSave(id, sent)
      items.forEach((e, i) => (e.id = ids[i]!))
      sent.exercises.forEach((e, i) => (e.id = ids[i]!))
      saved = JSON.stringify(sent)
      saveError.value = null
      return true
    } catch (e) {
      saveError.value = errorMessage(e)
      return false
    }
  }

  /** Save now. False when it failed; the changes stay on screen and `saveError` says why. */
  function flush(): Promise<boolean> {
    clearTimeout(timer)
    queue = queue.then(save)
    return queue
  }

  watch(input, () => {
    if (!meta.value || JSON.stringify(input.value) === saved) return
    clearTimeout(timer)
    timer = setTimeout(flush, SAVE_DELAY_MS)
  })
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
  })

  onScopeDispose(beforeClose(flush))

  /** Add exercises with the sets of last time, or three empty ones. */
  async function add(exercises: Exercise[]) {
    await loadLast(exercises.map((e) => e.id))
    const items = exercises.map((e): ExerciseItem => {
      const before = last.value.get(e.id)?.sets.map((s) => ({ ...s, done: false, notes: '' }))
      return {
        key: nextKey++,
        id: null,
        exerciseId: e.id,
        name: e.name,
        exerciseType: e.exerciseType,
        restSeconds: null,
        notes: '',
        sets: (before?.length ? before : [emptySet(), emptySet(), emptySet()].slice(0, hasReps(e.exerciseType) ? 3 : 1)).map(toSetItem),
      }
    })
    list.value = appendItems(list.value, items)
  }

  function addSet(e: ExerciseItem) {
    e.sets.push(toSetItem({ ...(e.sets.at(-1) ?? emptySet()), done: false, notes: '' }))
  }

  return {
    meta,
    name,
    notes,
    list,
    last,
    saveError,
    set,
    flush,
    add,
    addSet,
    move: (i: number, by: -1 | 1) => (list.value = moveItem(list.value, i, by)),
    remove: (i: number) => (list.value = removeItem(list.value, i)),
    toggleLink: (i: number) => (list.value.links[i] = !list.value.links[i]),
    /** Without a result a set cannot be done, so clearing its fields undoes it. */
    settle: (s: SetItem) => {
      if (s.done && !hasResult(s)) s.done = false
    },
    /** The workout with the current changes. */
    current: (): Workout | null =>
      meta.value && {
        ...meta.value,
        name: name.value,
        notes: notes.value,
        exercises: input.value.exercises.map((e, i) => {
          const { name: n, exerciseType } = list.value.items[i]!
          return { ...e, id: e.id ?? 0, name: n, exerciseType }
        }),
      },
  }
}

export type WorkoutEditor = ReturnType<typeof useWorkoutEditor>
