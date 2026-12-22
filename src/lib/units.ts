/**
 * Unit conversion for display and input. Stored values are always kilograms and metres
 * (PROJECT_SHEET D4); only the text a person reads or types uses the chosen units.
 */

export const WEIGHT_UNITS = ['kg', 'lb'] as const
export type WeightUnit = (typeof WEIGHT_UNITS)[number]

export const DISTANCE_UNITS = ['km', 'mi'] as const
export type DistanceUnit = (typeof DISTANCE_UNITS)[number]

const KG_PER: Record<WeightUnit, number> = { kg: 1, lb: 0.45359237 }
const METRES_PER: Record<DistanceUnit, number> = { km: 1000, mi: 1609.344 }

export const fromKilograms = (kg: number, unit: WeightUnit) => kg / KG_PER[unit]
export const toKilograms = (value: number, unit: WeightUnit) => value * KG_PER[unit]
export const fromMetres = (metres: number, unit: DistanceUnit) => metres / METRES_PER[unit]
export const toMetres = (value: number, unit: DistanceUnit) => value * METRES_PER[unit]

/** A typed number with a comma or a point; null when it is not a positive number. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.')
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}

/** A stored weight as shown in the chosen unit, without conversion noise. */
export const displayWeight = (kg: number, unit: WeightUnit) => Math.round(fromKilograms(kg, unit) * 100) / 100

/** A number for an input: no thousands separators, which `parseDecimal` does not read. */
export const formatPlain = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(value)

// Two decimals keep 1.25 kg plates exact and hide conversion noise.
const format = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)

export const formatWeight = (kg: number, unit: WeightUnit, locale: string) =>
  `${format(fromKilograms(kg, unit), locale)} ${unit}`

export const formatDistance = (metres: number, unit: DistanceUnit, locale: string) =>
  `${format(fromMetres(metres, unit), locale)} ${unit}`
