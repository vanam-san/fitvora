/** Splitting a day's calories into protein, carbohydrates and fat. */
export const KCAL_PER_GRAM = { protein: 4, carbohydrates: 4, fat: 9 } as const

/** Percent of the calories; the carbohydrates are the rest. */
export interface MacroSplit {
  protein: number
  fat: number
}

/** All of them stay in the usual ranges for adults: 10–35% protein, 45–65% carbohydrates, 20–35% fat. */
export const MACRO_SPLITS = [
  { value: 'balanced', label: 'Balanced', split: { protein: 20, fat: 30 } },
  { value: 'protein', label: 'More protein', split: { protein: 30, fat: 25 } },
  { value: 'carbs', label: 'More carbs', split: { protein: 15, fat: 25 } },
] as const satisfies readonly { value: string; label: string; split: MacroSplit }[]

export interface MacroShare {
  percent: number
  grams: number
}

/** Whole grams a day, or null when protein and fat are more than everything. */
export function macroGrams(calories: number, { protein, fat }: MacroSplit): Record<keyof typeof KCAL_PER_GRAM, MacroShare> | null {
  const carbohydrates = 100 - protein - fat
  if (protein < 0 || fat < 0 || carbohydrates < 0) return null
  const share = (percent: number, kcal: number) => ({ percent, grams: Math.round((calories * percent) / 100 / kcal) })
  return {
    protein: share(protein, KCAL_PER_GRAM.protein),
    carbohydrates: share(carbohydrates, KCAL_PER_GRAM.carbohydrates),
    fat: share(fat, KCAL_PER_GRAM.fat),
  }
}
