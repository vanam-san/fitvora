/** Mirrors `database/backup.rs` and `database/transfer`. */

export interface BackupContents {
  workouts: number
  routines: number
  foodEntries: number
  measurements: number
  /** Newest day with a finished workout, food or a measurement. */
  lastDate: string | null
}

export interface ImportCount {
  added: number
  /** Already on the phone, and left as they are. */
  kept: number
}

export type ImportSummary = Record<
  | 'workouts'
  | 'routines'
  | 'exercises'
  | 'categories'
  | 'foodEntries'
  | 'foods'
  | 'measurements'
  | 'measurementTypes'
  | 'goals'
  | 'weeklyPlan',
  ImportCount
>

export type CsvTable = 'workouts' | 'food' | 'measurements'
