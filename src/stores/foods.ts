import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { db } from '@/services/db'
import type { Food, FoodDetails } from '@/types/nutrition'

/** Food presets by name, read from SQLite and reloaded after every change. */
export const useFoodsStore = defineStore('foods', () => {
  const foods = ref<Food[]>([])
  const { status, error, load } = useLoader(async () => {
    foods.value = await db.foodList()
  })

  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await load()
    return result
  }

  return {
    foods,
    status,
    error,
    load,
    save: (id: number | null, input: FoodDetails) => change(db.foodSave(id, input)),
    remove: (id: number) => change(db.foodDelete(id)),
  }
})
