/** Mirrors `Profile` and `Dashboard` in `src-tauri/src/models/mod.rs`. */

export type Sex = 'female' | 'male'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
export type Aim = 'lose' | 'maintain' | 'gain'

export interface Profile {
  heightCm: number | null
  sex: Sex | null
  bornOn: string | null
  activity: Activity | null
  aim: Aim
}

export interface StoredDashboard {
  id: number
  name: string
  /** Read with `sanitizeCards`. */
  cards: unknown[]
}
