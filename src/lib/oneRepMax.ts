/**
 * One-rep max estimates (PROJECT_SHEET D5). Every formula multiplies the weight by a factor
 * that depends only on the reps, so dividing by the factor turns a 1RM back into a weight.
 */
export const ONE_REP_MAX_FORMULAS = [
  { id: 'epley', label: 'Epley', factor: (reps: number) => 1 + reps / 30 },
  { id: 'brzycki', label: 'Brzycki', factor: (reps: number) => 36 / (37 - reps) },
  { id: 'lombardi', label: 'Lombardi', factor: (reps: number) => reps ** 0.1 },
  { id: 'oconner', label: "O'Conner", factor: (reps: number) => 1 + reps / 40 },
  { id: 'wathan', label: 'Wathan', factor: (reps: number) => 100 / (48.8 + 53.8 * Math.exp(-0.075 * reps)) },
] as const
export type OneRepMaxFormula = (typeof ONE_REP_MAX_FORMULAS)[number]['id']

/** Beyond this the estimates say little, and Brzycki has no value from 37 reps on. */
export const MAX_ESTIMATE_REPS = 15

// One rep is the 1RM itself, which some formulas miss by a few percent.
const factor = (reps: number, formula: OneRepMaxFormula) =>
  reps === 1 ? 1 : ONE_REP_MAX_FORMULAS.find((f) => f.id === formula)!.factor(reps)

/** Estimated 1RM, in the unit of `weight`, for 1 to `MAX_ESTIMATE_REPS` reps. */
export const estimateOneRepMax = (weight: number, reps: number, formula: OneRepMaxFormula) => weight * factor(reps, formula)

/** The heaviest weight for that many reps, given a 1RM. */
export const weightForReps = (oneRepMax: number, reps: number, formula: OneRepMaxFormula) => oneRepMax / factor(reps, formula)
