import { invoke } from '@tauri-apps/api/core'
import type { Measurement, MeasurementGoal, MeasurementInput, MeasurementType, WeighIn } from '@/types/body'
import type { BackupContents, CsvTable, ImportSummary } from '@/types/data'
import type { ExerciseGoalMetric, Goals, ProgressSet, Records, Statistics, Targets, WorkoutStatistics } from '@/types/insights'
import type { Profile, StoredDashboard } from '@/types/profile'
import type { StepDay, StepStatus } from '@/types/steps'
import type { Food, FoodDetails, FoodEntry, FoodEntryInput, Meal, MealInput } from '@/types/nutrition'
import type {
  ExerciseInput,
  ExerciseLibrary,
  HistoryFilter,
  HistoryPage,
  LastPerformance,
  PlanDate,
  Routine,
  RoutineInput,
  RoutineSummary,
  RoutineUsage,
  WeeklyPlan,
  Workout,
  WorkoutInput,
  WorkoutRecord,
  WorkoutSummary,
} from '@/types/training'

/** Typed wrappers for the Rust commands in `src-tauri/src/commands`. Tauri only. */

export type Namespace = 'settings'

export interface KvEntry {
  key: string
  value: string
}

export const db = {
  kvLoad: (ns: Namespace) => invoke<KvEntry[]>('kv_load', { ns }),
  kvSet: (ns: Namespace, key: string, value: string) => invoke<void>('kv_set', { ns, key, value }),
  kvRemove: (ns: Namespace, key: string) => invoke<void>('kv_remove', { ns, key }),

  exerciseLibrary: () => invoke<ExerciseLibrary>('exercise_library'),
  exerciseCreate: (input: ExerciseInput) => invoke<number>('exercise_create', { input }),
  exerciseUpdate: (id: number, input: ExerciseInput) => invoke<void>('exercise_update', { id, input }),
  exerciseSetFavourite: (id: number, favourite: boolean) => invoke<void>('exercise_set_favourite', { id, favourite }),
  /** Names of the routines that contain the exercise. */
  exerciseUsage: (id: number) => invoke<string[]>('exercise_usage', { id }),
  exerciseDelete: (id: number) => invoke<void>('exercise_delete', { id }),
  categoryCreate: (name: string, colour: string) => invoke<number>('category_create', { name, colour }),
  categoryUpdate: (id: number, name: string, colour: string) => invoke<void>('category_update', { id, name, colour }),
  categoryDelete: (id: number) => invoke<void>('category_delete', { id }),
  categoryReorder: (ids: number[]) => invoke<void>('category_reorder', { ids }),

  routineList: () => invoke<RoutineSummary[]>('routine_list'),
  routineGet: (id: number) => invoke<Routine>('routine_get', { id }),
  routineSave: (id: number | null, input: RoutineInput) => invoke<number>('routine_save', { id, input }),
  routineDuplicate: (id: number) => invoke<number>('routine_duplicate', { id }),
  routineUsage: (id: number, today: string) => invoke<RoutineUsage>('routine_usage', { id, today }),
  routineDelete: (id: number) => invoke<void>('routine_delete', { id }),
  routineReorder: (ids: number[]) => invoke<void>('routine_reorder', { ids }),

  planGet: () => invoke<WeeklyPlan>('plan_get'),
  planSave: (plan: WeeklyPlan) => invoke<void>('plan_save', { plan }),
  planDates: (from: string, count: number) => invoke<PlanDate[]>('plan_dates', { from, count }),
  planSkip: (date: string) => invoke<void>('plan_skip', { date }),
  planSwap: (date: string, routineId: number) => invoke<void>('plan_swap', { date, routineId }),
  planClearChange: (date: string) => invoke<void>('plan_clear_change', { date }),

  /** The workout being done or paused. */
  workoutCurrent: () => invoke<Workout | null>('workout_current'),
  workoutGet: (id: number) => invoke<Workout>('workout_get', { id }),
  /** Planned workouts, everything finished today, and the last few finished ones. */
  workoutOverview: (today: string) => invoke<WorkoutSummary[]>('workout_overview', { today }),
  /** Every workout from one day to another, both included. */
  workoutHistory: (from: string, to: string, filter: HistoryFilter) => invoke<WorkoutSummary[]>('workout_history', { from, to, filter }),
  /** Finished workouts after the workout `before`, newest first. */
  workoutHistoryPage: (before: number | null, filter: HistoryFilter) => invoke<HistoryPage>('workout_history_page', { before, filter }),
  workoutLast: (exerciseIds: number[]) => invoke<LastPerformance[]>('workout_last', { exerciseIds }),
  workoutStart: (routineId: number | null, today: string) => invoke<number>('workout_start', { routineId, today }),
  workoutStartPlanned: (id: number, today: string) => invoke<void>('workout_start_planned', { id, today }),
  /** Returns the ids of the exercises in their order. */
  workoutSave: (id: number, input: WorkoutInput) => invoke<number[]>('workout_save', { id, input }),
  workoutPause: (id: number, paused: boolean) => invoke<void>('workout_pause', { id, paused }),
  workoutRest: (id: number, endsAt: number | null) => invoke<void>('workout_rest', { id, endsAt }),
  workoutFinish: (id: number) => invoke<void>('workout_finish', { id }),
  workoutRecords: (id: number) => invoke<WorkoutRecord[]>('workout_records', { id }),
  workoutCopy: (id: number, date: string, today: string) => invoke<number>('workout_copy', { id, date, today }),
  workoutMove: (id: number, date: string, today: string) => invoke<void>('workout_move', { id, date, today }),
  workoutDelete: (id: number) => invoke<void>('workout_delete', { id }),

  /** Food presets by name. */
  foodList: () => invoke<Food[]>('food_list'),
  foodSave: (id: number | null, input: FoodDetails) => invoke<number>('food_save', { id, input }),
  foodDelete: (id: number) => invoke<void>('food_delete', { id }),
  /** Everything logged on a day, in the order it was added. */
  foodDay: (date: string) => invoke<FoodEntry[]>('food_day', { date }),
  foodEntryGet: (id: number) => invoke<FoodEntry>('food_entry_get', { id }),
  foodEntrySave: (id: number | null, input: FoodEntryInput) => invoke<number>('food_entry_save', { id, input }),
  foodEntryDelete: (id: number) => invoke<void>('food_entry_delete', { id }),
  /** Meal presets by name, each with its foods. */
  mealList: () => invoke<Meal[]>('meal_list'),
  mealSave: (id: number | null, input: MealInput) => invoke<number>('meal_save', { id, input }),
  mealDelete: (id: number) => invoke<void>('meal_delete', { id }),
  /** Add every food of a meal preset to a day. */
  mealLog: (id: number, date: string) => invoke<void>('meal_log', { id, date }),

  /** Every measurement in its order, hidden ones included. */
  measurementTypes: () => invoke<MeasurementType[]>('measurement_types'),
  measurementTypeSave: (id: number | null, name: string, unit: string) => invoke<number>('measurement_type_save', { id, name, unit }),
  measurementTypeShow: (id: number, visible: boolean) => invoke<void>('measurement_type_show', { id, visible }),
  measurementTypeReorder: (ids: number[]) => invoke<void>('measurement_type_reorder', { ids }),
  measurementTypeDelete: (id: number) => invoke<void>('measurement_type_delete', { id }),
  /** Null removes the goal. */
  measurementGoalSet: (id: number, goal: MeasurementGoal | null, today: string) => invoke<void>('measurement_goal_set', { id, goal, today }),
  /** Every value of a measurement, newest first. */
  measurementList: (typeId: number) => invoke<Measurement[]>('measurement_list', { typeId }),
  measurementAdd: (typeId: number, input: MeasurementInput) => invoke<number>('measurement_add', { typeId, input }),
  measurementUpdate: (id: number, input: MeasurementInput) => invoke<void>('measurement_update', { id, input }),
  measurementDelete: (id: number) => invoke<void>('measurement_delete', { id }),
  weighInLast: () => invoke<WeighIn>('weigh_in_last'),

  /** Every done set of an exercise in finished workouts, oldest first. */
  progressSets: (exerciseId: number) => invoke<ProgressSet[]>('progress_sets', { exerciseId }),
  recordList: () => invoke<Records>('record_list'),
  /** Days from one to another, both included, that have something. */
  statisticsRange: (from: string, to: string) => invoke<Statistics>('statistics_range', { from, to }),
  /** One finished workout, the newest for null; null when there is none. */
  statisticsWorkout: (id: number | null) => invoke<WorkoutStatistics | null>('statistics_workout', { id }),
  goalList: () => invoke<Goals>('goal_list'),
  /** Null removes the goal. */
  exerciseGoalSet: (exerciseId: number, metric: ExerciseGoalMetric, target: number | null, today: string) =>
    invoke<void>('exercise_goal_set', { exerciseId, metric, target, today }),
  targetsSet: (targets: Targets) => invoke<void>('targets_set', { targets }),

  profileGet: () => invoke<Profile>('profile_get'),
  profileSet: (profile: Profile) => invoke<void>('profile_set', { profile }),

  dashboardList: () => invoke<StoredDashboard[]>('dashboard_list'),
  dashboardSave: (id: number | null, name: string, cards: object[]) => invoke<number>('dashboard_save', { id, name, cards }),
  dashboardReorder: (ids: number[]) => invoke<void>('dashboard_reorder', { ids }),
  dashboardDelete: (id: number) => invoke<void>('dashboard_delete', { id }),

  /** Copy new steps into the database and say how the counter is doing. */
  stepsSync: (today: string) => invoke<StepStatus>('steps_sync', { today }),
  /** Asks for the permission when needed; false when it was refused. */
  stepsTurn: (on: boolean) => invoke<boolean>('steps_turn', { on }),
  stepsPause: (paused: boolean, untilMs: number | null) => invoke<void>('steps_pause', { paused, untilMs }),
  stepsOpenSettings: (page: 'battery' | 'app') => invoke<void>('steps_open_settings', { page }),
  stepsDismiss: () => invoke<void>('steps_dismiss'),
  /** Days with steps from one to another, both included, oldest first. */
  stepsDays: (from: string, to: string) => invoke<StepDay[]>('steps_days', { from, to }),
  /** 24 counts, from midnight. */
  stepsHours: (day: string) => invoke<number[]>('steps_hours', { day }),
  stepsCorrect: (day: string, steps: number | null, today: string) => invoke<void>('steps_correct', { day, steps, today }),

  /** Open Android's share sheet. */
  shareText: (text: string) => invoke<void>('share_text', { text }),

  /** The clock and other icons of Android's bars: light ones for a dark app. */
  systemBarsDark: (dark: boolean) => invoke<void>('system_bars_dark', { dark }),

  /** Locations come from the system file picker. */
  backupSave: (target: string) => invoke<void>('backup_save', { target }),
  backupInspect: (source: string) => invoke<BackupContents>('backup_inspect', { source }),
  backupRestore: (source: string) => invoke<void>('backup_restore', { source }),
  /** When the copy for "Undo" was made, in Unix milliseconds. */
  undoStatus: () => invoke<number | null>('undo_status'),
  undoRestore: () => invoke<void>('undo_restore'),
  exportJson: (target: string) => invoke<void>('export_json', { target }),
  exportCsv: (table: CsvTable, target: string) => invoke<void>('export_csv', { table, target }),
  /** What an import would add; changes nothing. */
  importInspect: (source: string) => invoke<ImportSummary>('import_inspect', { source }),
  importApply: (source: string) => invoke<ImportSummary>('import_apply', { source }),
}

/** Normalise an IPC rejection (a string from `AppError`) into a message. */
export function errorMessage(e: unknown): string {
  if (typeof e === 'string') return e
  // Errors of Android plugins are plain objects with a message.
  if (typeof e === 'object' && e && 'message' in e && typeof e.message === 'string') return e.message
  return String(e)
}
