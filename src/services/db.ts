import { invoke } from '@tauri-apps/api/core'
import type {
  ExerciseInput,
  ExerciseLibrary,
  PlanDate,
  Routine,
  RoutineInput,
  RoutineSummary,
  RoutineUsage,
  WeeklyPlan,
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
}

/** Normalise an IPC rejection (a string from `AppError`) into a message. */
export function errorMessage(e: unknown): string {
  if (typeof e === 'string') return e
  // Errors of Android plugins are plain objects with a message.
  if (typeof e === 'object' && e && 'message' in e && typeof e.message === 'string') return e.message
  return String(e)
}
