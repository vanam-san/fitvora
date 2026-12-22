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

/** A field is null when the exercise type does not use it or it is not filled in yet. */
export interface WorkoutSet {
  weightKg: number | null
  reps: number | null
  distanceM: number | null
  durationSeconds: number | null
  done: boolean
  notes: string
}

export interface WorkoutExercise {
  id: number
  /** Null after the exercise was deleted from the library. */
  exerciseId: number | null
  name: string
  exerciseType: ExerciseType
  supersetGroup: number | null
  restSeconds: number | null
  notes: string
  sets: WorkoutSet[]
}

export type WorkoutStatus = 'planned' | 'active' | 'paused' | 'completed'

export interface Workout {
  id: number
  name: string
  routineId: number | null
  /** Local `YYYY-MM-DD`. */
  date: string
  status: WorkoutStatus
  notes: string
  startedAtMs: number | null
  completedAtMs: number | null
  /** Time counted before `resumedAtMs`, which is set while the clock runs. */
  elapsedMs: number
  resumedAtMs: number | null
  restEndsAtMs: number | null
  exercises: WorkoutExercise[]
}

export interface WorkoutInput {
  name: string
  notes: string
  /** `id` is null for an exercise that is being added. */
  exercises: (Omit<WorkoutExercise, 'id' | 'name' | 'exerciseType'> & { id: number | null })[]
}

export interface WorkoutSummary {
  id: number
  name: string
  routineId: number | null
  date: string
  status: WorkoutStatus
  elapsedMs: number
  exerciseCount: number
  /** Done sets; all sets while the workout is planned. */
  setCount: number
  colour: string | null
}

/** Workouts with one exercise, or with any exercise of a category; null allows all. */
export interface HistoryFilter {
  exerciseId: number | null
  categoryId: number | null
}

export interface HistoryPage {
  /** Planned workouts and the one in progress, on the first page only. */
  open: WorkoutSummary[]
  /** Newest first. */
  finished: WorkoutSummary[]
  more: boolean
}

export interface LastPerformance {
  exerciseId: number
  date: string
  sets: WorkoutSet[]
}

/** A new best: kilograms, repetitions, metres or seconds, by exercise type. */
export interface WorkoutRecord {
  exerciseName: string
  exerciseType: ExerciseType
  value: number
}
