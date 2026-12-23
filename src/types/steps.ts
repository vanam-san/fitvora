/** Mirrors the step models in `src-tauri/src/models/mod.rs`. */

export interface StepDay {
  date: string
  steps: number
  /** Some steps may belong to an earlier day: the counter did not run for a while. */
  estimated: boolean
  corrected: boolean
}

export interface StepStatus {
  /** The phone has a step sensor. */
  available: boolean
  /** Turned on by the person. */
  on: boolean
  /** Counting is allowed by Android. */
  allowed: boolean
  paused: boolean
  /** Null while paused is until the person goes on. */
  pausedUntilMs: number | null
  interruptedMs: number | null
  batteryUnrestricted: boolean
}
