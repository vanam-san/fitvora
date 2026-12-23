import type { Sex } from '@/types/profile'

/**
 * Body fat from tape measurements in centimetres: the equations Hodgdon and Beckett made for the
 * United States Navy, from adults. Men are off by about 3.5 points, women by about 3.6.
 */
export interface TapeMeasurements {
  sex: Sex
  heightCm: number
  neckCm: number
  waistCm: number
  /** Only used for women. */
  hipsCm: number | null
}

/** Results outside this range come from a measuring or typing mistake. */
const PLAUSIBLE = { min: 2, max: 70 }

/** Percent with one decimal, or null when the measurements cannot belong together. */
export function bodyFatPercent({ sex, heightCm, neckCm, waistCm, hipsCm }: TapeMeasurements): number | null {
  const girth = sex === 'male' ? waistCm - neckCm : waistCm + (hipsCm ?? Number.NaN) - neckCm
  if (!(girth > 0)) return null
  const density =
    sex === 'male'
      ? 1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm)
      : 1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(heightCm)
  const percent = Math.round((495 / density - 450) * 10) / 10
  return percent >= PLAUSIBLE.min && percent <= PLAUSIBLE.max ? percent : null
}
