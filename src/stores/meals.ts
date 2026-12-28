import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { db } from '@/services/db'
import type { Meal, MealInput } from '@/types/nutrition'

/** Meal presets by name, read from SQLite and reloaded after every change. */
export const useMealsStore = defineStore('meals', () => {
  const meals = ref<Meal[]>([])
  const { status, error, load } = useLoader(async () => {
    meals.value = await db.mealList()
  })

  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await load()
    return result
  }

  return {
    meals,
    status,
    error,
    load,
    save: (id: number | null, input: MealInput) => change(db.mealSave(id, input)),
    remove: (id: number) => change(db.mealDelete(id)),
  }
})
