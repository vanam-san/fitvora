/** Data sent by the Rust commands (`src-tauri/src/models`). */

export type ExerciseType = 'weight_reps' | 'reps' | 'distance_time' | 'time'

export interface Category {
  id: number
  name: string
  /** `#rrggbb`. */
  colour: string
}

export interface ExerciseInput {
  name: string
  categoryId: number | null
  exerciseType: ExerciseType
  primaryMuscle: string
  secondaryMuscles: string
  equipment: string
  instructions: string
}

export interface Exercise extends ExerciseInput {
  id: number
  favourite: boolean
  builtIn: boolean
}

export interface ExerciseLibrary {
  categories: Category[]
  exercises: Exercise[]
}

export interface RoutineSummary {
  id: number
  name: string
  exerciseCount: number
  setCount: number
  colour: string | null
}

export interface RoutineExercise {
  exerciseId: number
  /** Neighbours with the same number are a superset. */
  supersetGroup: number | null
  plannedSets: number
  /** Null for exercise types without reps. */
  plannedReps: number | null
  /** Null uses the default rest from Settings. */
  restSeconds: number | null
  notes: string
}

export interface RoutineInput {
  name: string
  notes: string
  exercises: RoutineExercise[]
}

export interface Routine extends RoutineInput {
  id: number
}

export interface RoutineUsage {
  /** ISO weekdays, 1 = Monday. */
  weekdays: number[]
  swapDates: string[]
}

export interface WeeklyPlan {
  /** Local `YYYY-MM-DD`; null while the plan is off. */
  startsOn: string | null
  days: { weekday: number; routineId: number }[]
}

export interface PlanDate {
  date: string
  routineId: number | null
  routineName: string | null
  colour: string | null
  /** The weekday's routine without the change. */
  plannedName: string | null
  change: 'skip' | 'swap' | null
}
