/** Running pace and expected race times. Distances are metres, times seconds, paces seconds per metre. */
export const RACES = [
  { label: '5 km', metres: 5000 },
  { label: '10 km', metres: 10_000 },
  { label: 'Half marathon', metres: 21_097.5 },
  { label: 'Marathon', metres: 42_195 },
] as const

export type RunPart = 'pace' | 'time' | 'distance'
export interface Run {
  metres: number
  seconds: number
  pace: number
}

/** The whole run from the two parts that are known, or null while one of them is missing. */
export function solveRun(find: RunPart, known: { metres: number | null; seconds: number | null; pace: number | null }): Run | null {
  const { metres, seconds, pace } = known
  if (find === 'pace') return metres && seconds ? { metres, seconds, pace: seconds / metres } : null
  if (find === 'time') return metres && pace ? { metres, seconds: metres * pace, pace } : null
  return seconds && pace ? { metres: seconds / pace, seconds, pace } : null
}

/** Riegel's formula was made for efforts between about 3½ minutes and 4 hours. */
const RIEGEL = { exponent: 1.06, min: 210, max: 13_800 }

/** The expected seconds for another distance at the same effort, or null for runs the formula does not suit. */
export const predictTime = (run: Run, metres: number) =>
  run.seconds >= RIEGEL.min && run.seconds <= RIEGEL.max ? run.seconds * (metres / run.metres) ** RIEGEL.exponent : null
