/** Mirrors the progress, statistics and goal models in `src-tauri/src/models/mod.rs`. */
import type { MeasuredValue } from '@/types/body'
import type { Nutrients } from '@/types/nutrition'

export interface ProgressSet {
  workoutId: number
  date: string
  weightKg: number | null
  reps: number | null
  distanceM: number | null
  durationSeconds: number | null
}

/** A best value, and when it was reached first. */
export interface Best {
  value: number
  date: string
  workoutId: number
}

/** The heaviest weight for exactly `reps` reps; 16 stands for 16 and more. */
export interface RepBest extends Best {
  reps: number
}

/** Bests of one set, except `volume`, which is of one workout. */
export interface ExerciseBests {
  exerciseId: number
  workouts: number
  lastDate: string
  weight: Best | null
  reps: Best | null
  volume: Best | null
  distance: Best | null
  time: Best | null
  /** Metres per second. */
  speed: Best | null
  /** By rising reps; numbers never done are missing. */
  repBests: RepBest[]
}

export interface NewRecord extends Best {
  exerciseId: number
}

export interface Records {
  exercises: ExerciseBests[]
  /** Newest first. */
  newest: NewRecord[]
}

export interface TrainingTotals {
  workouts: number
  elapsedMs: number
  sets: number
  reps: number
  volumeKg: number
  distanceM: number
}

export interface TrainingDay extends TrainingTotals {
  date: string
}

/** Done sets of a category; the name is null for sets without one. */
export interface CategorySets {
  name: string | null
  colour: string | null
  sets: number
}

export interface FoodDay extends Nutrients {
  date: string
}

/** Days in a range that have something, oldest first. */
export interface Statistics {
  training: TrainingDay[]
  categories: CategorySets[]
  food: FoodDay[]
  weights: MeasuredValue[]
}

export interface WorkoutStatistics {
  id: number
  name: string
  date: string
  totals: TrainingTotals
  categories: CategorySets[]
  previous: number | null
  next: number | null
}

export type ExerciseGoalMetric = 'estimated_1rm' | 'weight' | 'reps' | 'volume' | 'distance' | 'time'

/** The target is in kilograms, repetitions, metres or seconds. */
export interface ExerciseGoal {
  exerciseId: number
  metric: ExerciseGoalMetric
  target: number
}

/** Workouts for each week, and kilocalories, grams and steps for each day; null is not set. */
export type Targets = { workoutsPerWeek: number | null; stepsPerDay: number | null } & { [K in keyof Nutrients]: number | null }

export interface Goals {
  exercises: ExerciseGoal[]
  targets: Targets
}
