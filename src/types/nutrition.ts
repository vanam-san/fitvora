/** Mirrors the nutrition models in `src-tauri/src/models/mod.rs`. */

/** Kilocalories, and grams of the rest. */
export interface Nutrients {
  calories: number
  protein: number
  carbohydrates: number
  fat: number
  fibre: number
}

/** A food and what one serving of it contains. */
export interface FoodDetails extends Nutrients {
  name: string
  /** What one serving is, such as `100 g`; may be empty. */
  serving: string
}

/** A food preset. */
export interface Food extends FoodDetails {
  id: number
}

export type FoodKind = 'meal' | 'snack' | 'drink'

/** Something eaten or drunk on a day, with its own copy of the food. */
export interface FoodEntryInput extends FoodDetails {
  foodId: number | null
  date: string
  kind: FoodKind
  servings: number
}

export interface FoodEntry extends FoodEntryInput {
  id: number
}

/** One food of a meal preset, with its own copy of the food. */
export interface MealFood extends FoodDetails {
  kind: FoodKind
  servings: number
}

export interface MealInput {
  name: string
  foods: MealFood[]
}

/** Foods that are logged together. */
export interface Meal extends MealInput {
  id: number
}
