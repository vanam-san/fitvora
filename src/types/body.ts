/** Mirrors the measurement models in `src-tauri/src/models/mod.rs`. */

export type GoalDirection = 'increase' | 'decrease' | 'reach'

/** Where a measurement should go; only "reach" needs a target. */
export interface MeasurementGoal {
  direction: GoalDirection
  target: number | null
}

export interface MeasuredValue {
  date: string
  value: number
}

/** Something that is measured, with its two newest values. */
export interface MeasurementType {
  id: number
  /** Fixed name of a built-in type; null for the user's own. */
  key: string | null
  name: string
  /** Values in `kg` are shown in the weight unit chosen in Settings, others as written. */
  unit: string
  visible: boolean
  entries: number
  latest: MeasuredValue | null
  previous: MeasuredValue | null
  goal: MeasurementGoal | null
}

export interface MeasurementInput extends MeasuredValue {
  notes: string
}

export interface Measurement extends MeasurementInput {
  id: number
}

/** The type body weight is logged under, and the last weigh-in. */
export interface WeighIn {
  typeId: number
  latest: MeasuredValue | null
}
