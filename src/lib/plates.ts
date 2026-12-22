import type { WeightUnit } from '@/lib/units'

/**
 * Plates for a barbell. Bars and plates are made in kilograms or in pounds, so everything
 * here is in one of those units and nothing is converted.
 */

/** Plate sizes to choose from, heaviest first. */
export const PLATE_SIZES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5],
  lb: [45, 35, 25, 10, 5, 2.5, 1.25],
}
export const DEFAULT_PLATES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
}
export const DEFAULT_BAR: Record<WeightUnit, number> = { kg: 20, lb: 45 }
export const MAX_BAR = 200

export interface Load {
  /** Bar and plates together. */
  total: number
  /** Plates on one side, heaviest first. */
  perSide: number[]
}

/** The closest loads not above and not below a target; the same load when it fits exactly. */
export interface Loads {
  /** Null when the target is lighter than the bar. */
  below: Load | null
  /** Null when no plates are available. */
  above: Load | null
}

// Whole hundredths avoid rounding errors.
const hundredths = (value: number) => Math.round(value * 100)
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/**
 * Loads around `target` with the fewest plates. Looks at every weight that can be made:
 * always taking the largest plate first misses 20 + 20 when there are only 25s and 20s.
 */
export function findLoads(target: number, bar: number, plates: readonly number[]): Loads {
  const side = (hundredths(target) - hundredths(bar)) / 2
  const empty: Load = { total: bar, perSide: [] }
  if (side < 0) return { below: null, above: empty }
  if (!plates.length) return { below: empty, above: side === 0 ? empty : null }

  const sizes = plates.map(hundredths).sort((a, b) => b - a)
  const step = sizes.reduce(gcd)
  // Some number of the smallest plates always lands within one plate above the target.
  const limit = Math.floor((side + sizes.at(-1)!) / step)
  const count = new Array<number>(limit + 1).fill(Infinity)
  const last = new Array<number>(limit + 1).fill(0)
  count[0] = 0
  for (let i = 1; i <= limit; i++) {
    for (const size of sizes) {
      const from = i - size / step
      if (from >= 0 && count[from]! + 1 < count[i]!) {
        count[i] = count[from]! + 1
        last[i] = size
      }
    }
  }

  const load = (index: number): Load => {
    const perSide: number[] = []
    for (let i = index; i > 0; i -= last[i]! / step) perSide.push(last[i]! / 100)
    return { total: (hundredths(bar) + 2 * index * step) / 100, perSide: perSide.sort((a, b) => b - a) }
  }
  let below = Math.floor(side / step)
  while (count[below] === Infinity) below--
  let above = Math.ceil(side / step)
  while (count[above] === Infinity) above++
  return { below: load(below), above: load(above) }
}

/** The load closest to the target; the lighter one when both are as close. */
export function nearestLoad(target: number, { below, above }: Loads): Load | null {
  if (!below || !above) return below ?? above
  return above.total - target < target - below.total ? above : below
}

/** `[20, 20, 5]` as two 20s and one 5. */
export function groupPlates(perSide: readonly number[]): { size: number; count: number }[] {
  return [...new Set(perSide)].map((size) => ({ size, count: perSide.filter((p) => p === size).length }))
}
