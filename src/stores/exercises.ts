import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { db } from '@/services/db'
import type { Category, Exercise, ExerciseInput } from '@/types/training'

/** The exercise library, read from SQLite and reloaded after every change. */
export const useExercisesStore = defineStore('exercises', () => {
  const categories = ref<Category[]>([])
  const exercises = ref<Exercise[]>([])
  const byId = computed(() => new Map(exercises.value.map((e) => [e.id, e])))
  const categoryById = computed(() => new Map(categories.value.map((c) => [c.id, c])))

  const { status, error, load } = useLoader(async () => {
    const library = await db.exerciseLibrary()
    categories.value = library.categories
    exercises.value = library.exercises
  })

  /** Run a change, then reload; a failed change is thrown for the page to show. */
  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await load()
    return result
  }

  return {
    categories,
    exercises,
    byId,
    categoryById,
    status,
    error,
    load,
    save: (id: number | null, input: ExerciseInput) =>
      change<unknown>(id === null ? db.exerciseCreate(input) : db.exerciseUpdate(id, input)),
    setFavourite: (id: number, favourite: boolean) => change(db.exerciseSetFavourite(id, favourite)),
    remove: (id: number) => change(db.exerciseDelete(id)),
    saveCategory: (id: number | null, name: string, colour: string) =>
      change<unknown>(id === null ? db.categoryCreate(name, colour) : db.categoryUpdate(id, name, colour)),
    removeCategory: (id: number) => change(db.categoryDelete(id)),
    reorderCategories: (ids: number[]) => change(db.categoryReorder(ids)),
  }
})
