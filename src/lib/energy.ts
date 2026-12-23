import { dayToDate } from '@/lib/dates'
import type { Activity, Aim, Profile, Sex } from '@/types/profile'

/**
 * BMI and daily calories. The estimates are for adults: BMI ranges of the World Health
 * Organization, and the Mifflin-St Jeor formula times a factor for the activity level.
 */
export const ADULT_AGE = 18

export const ACTIVITIES = [
  { value: 'sedentary', label: 'Mostly sitting', hint: 'Little or no exercise', factor: 1.2 },
  { value: 'light', label: 'Lightly active', hint: 'Exercise 1–3 days a week', factor: 1.375 },
  { value: 'moderate', label: 'Moderately active', hint: 'Exercise 3–5 days a week', factor: 1.55 },
  { value: 'active', label: 'Very active', hint: 'Hard exercise 6–7 days a week', factor: 1.725 },
  { value: 'very_active', label: 'Extremely active', hint: 'Physical work or training twice a day', factor: 1.9 },
] as const satisfies readonly { value: Activity; label: string; hint: string; factor: number }[]

export const SEXES = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
] as const satisfies readonly { value: Sex; label: string }[]

/** Kilocalories a day added to what keeps the weight. */
export const AIMS = [
  { value: 'lose', label: 'Lose', change: -500 },
  { value: 'maintain', label: 'Maintain', change: 0 },
  { value: 'gain', label: 'Gain', change: 300 },
] as const satisfies readonly { value: Aim; label: string; change: number }[]

const BMI_RANGES = [
  { below: 18.5, label: 'Underweight' },
  { below: 25, label: 'Healthy weight' },
  { below: 30, label: 'Overweight' },
  { below: Infinity, label: 'Obesity' },
] as const

export function ageOn(bornOn: string, today: string): number {
  const [born, now] = [dayToDate(bornOn), dayToDate(today)]
  const before = now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())
  return now.getFullYear() - born.getFullYear() - (before ? 1 : 0)
}

/** With one decimal, as it is shown, so the range always fits the number. */
export const bodyMassIndex = (kg: number, heightCm: number) => Math.round((kg / (heightCm / 100) ** 2) * 10) / 10

export const bmiLabel = (bmi: number) => BMI_RANGES.find((r) => bmi < r.below)!.label

/** The weights in kilograms with a BMI from 18.5 to 24.9 at this height. */
export const healthyWeights = (heightCm: number): [number, number] => [18.5 * (heightCm / 100) ** 2, 24.9 * (heightCm / 100) ** 2]

const tens = (kcal: number) => Math.round(kcal / 10) * 10

export interface Energy {
  bmi: number
  bmiLabel: string
  healthy: [number, number]
  /** Kilocalories a day at rest, for the activity level, and for the aim. */
  rest: number
  daily: number
  goal: number
  /** The aim would go below the calories at rest, so the goal stops there. */
  limited: boolean
}

/** Everything an estimate for one adult needs. */
export interface EnergyInput {
  kg: number
  heightCm: number
  age: number
  sex: Sex
  activity: Activity
  aim: Aim
}

export function energyFor({ kg, heightCm, age, sex, activity, aim }: EnergyInput): Energy {
  const resting = 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
  const active = resting * ACTIVITIES.find((a) => a.value === activity)!.factor
  const wanted = active + AIMS.find((a) => a.value === aim)!.change
  const bmi = bodyMassIndex(kg, heightCm)
  return {
    bmi,
    bmiLabel: bmiLabel(bmi),
    healthy: healthyWeights(heightCm),
    rest: tens(resting),
    daily: tens(active),
    goal: tens(Math.max(wanted, resting)),
    limited: wanted < resting,
  }
}

export type EnergyResult = { status: 'ready'; energy: Energy } | { status: 'minor' } | { status: 'missing'; missing: string[] }

export function estimateEnergy(profile: Profile, kg: number | null, today: string): EnergyResult {
  const { heightCm, sex, bornOn, activity, aim } = profile
  // Said first: someone under 18 is not asked for the rest.
  if (bornOn && ageOn(bornOn, today) < ADULT_AGE) return { status: 'minor' }
  if (kg === null || heightCm === null || !sex || !bornOn || !activity) {
    const missing = [kg === null && 'weight', heightCm === null && 'height', !sex && 'sex', !bornOn && 'date of birth', !activity && 'activity level']
    return { status: 'missing', missing: missing.filter((m): m is string => !!m) }
  }
  return { status: 'ready', energy: energyFor({ kg, heightCm, age: ageOn(bornOn, today), sex, activity, aim }) }
}

export const CM_PER_INCH = 2.54

/** Whole feet and inches, for people who use pounds. */
export function feetAndInches(cm: number): { feet: number; inches: number } {
  const inches = Math.round(cm / CM_PER_INCH)
  return { feet: Math.floor(inches / 12), inches: inches % 12 }
}
export const fromFeetAndInches = (feet: number, inches: number) => Math.round((feet * 12 + inches) * CM_PER_INCH * 10) / 10
