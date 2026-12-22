import { formatNumber } from '@/lib/format'
import { parseDecimal } from '@/lib/units'
import type { Food, FoodDetails, FoodKind, Nutrients } from '@/types/nutrition'

export const NUTRIENTS = [
  { key: 'calories', label: 'Calories', unit: 'kcal', max: 20_000 },
  { key: 'protein', label: 'Protein', unit: 'g', max: 5000 },
  { key: 'carbohydrates', label: 'Carbs', unit: 'g', max: 5000 },
  { key: 'fat', label: 'Fat', unit: 'g', max: 5000 },
] as const satisfies readonly { key: keyof Nutrients; label: string; unit: string; max: number }[]

export const FOOD_KINDS = [
  { value: 'meal', label: 'Meal', plural: 'Meals' },
  { value: 'snack', label: 'Snack', plural: 'Snacks' },
  { value: 'drink', label: 'Drink', plural: 'Drinks' },
] as const satisfies readonly { value: FoodKind; label: string; plural: string }[]

export const MAX_SERVINGS = 1000

/** The sum of the foods times their servings. */
export function totalNutrients(items: readonly (Nutrients & { servings: number })[]): Nutrients {
  const total: Nutrients = { calories: 0, protein: 0, carbohydrates: 0, fat: 0 }
  for (const item of items) for (const { key } of NUTRIENTS) total[key] += item[key] * item.servings
  return total
}

/** Whole kilocalories and tenths of a gram. */
export const formatNutrient = (key: keyof Nutrients, value: number) => formatNumber(key === 'calories' ? Math.round(value) : value)

/** One line such as `420 kcal · 20 g protein · 35 g carbs · 9.5 g fat`. */
export const nutrientText = (n: Nutrients) =>
  NUTRIENTS.map(({ key, label, unit }) => `${formatNutrient(key, n[key])} ${unit}${key === 'calories' ? '' : ` ${label.toLowerCase()}`}`).join(' · ')

export function parseNutrient(text: string, max: number): number | null {
  const value = parseDecimal(text)
  return value !== null && value <= max ? value : null
}

/** Fields show two decimals, so nothing smaller than 0.01 is accepted. */
export function parseServings(text: string): number | null {
  const value = parseDecimal(text)
  return value !== null && value >= 0.01 && value <= MAX_SERVINGS ? value : null
}

/** A food while it is being typed; an empty nutrient counts as 0. */
export type FoodForm = Pick<FoodDetails, 'name' | 'serving'> & Record<keyof Nutrients, number | null>

export const foodForm = (food?: FoodDetails): FoodForm => ({
  name: food?.name ?? '',
  serving: food?.serving ?? '',
  calories: food?.calories ?? null,
  protein: food?.protein ?? null,
  carbohydrates: food?.carbohydrates ?? null,
  fat: food?.fat ?? null,
})

export const foodDetails = (form: FoodForm): FoodDetails => ({
  name: form.name,
  serving: form.serving,
  calories: form.calories ?? 0,
  protein: form.protein ?? 0,
  carbohydrates: form.carbohydrates ?? 0,
  fat: form.fat ?? 0,
})

/** Presets whose name contains every word of the search. */
export function searchFoods(foods: Food[], search: string): Food[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  return foods.filter((f) => words.every((w) => f.name.toLowerCase().includes(w)))
}
