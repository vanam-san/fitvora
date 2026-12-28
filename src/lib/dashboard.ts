import { NUTRIENTS } from '@/lib/nutrition'
import { METRIC_LABEL, type Metric } from '@/lib/progress'

/** The cards of a dashboard. They are kept as JSON, so what is read is checked field by field. */

export const CARD_PERIODS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
] as const
export type CardPeriod = (typeof CARD_PERIODS)[number]['value']

/** On a tablet a wide card spans both columns. */
export const CARD_SIZES = [
  { value: 'half', label: 'One column' },
  { value: 'wide', label: 'Both columns' },
] as const
export type CardSize = (typeof CARD_SIZES)[number]['value']

export const TRAINING_MEASURES = [
  { value: 'workouts', label: 'Workouts' },
  { value: 'elapsedMs', label: 'Time' },
  { value: 'volumeKg', label: 'Volume' },
  { value: 'sets', label: 'Sets' },
] as const
export type TrainingMeasure = (typeof TRAINING_MEASURES)[number]['value']

/** `needs`: what else has to be chosen for the card. */
export const CARD_KINDS = [
  { kind: 'steps', title: 'Steps', text: 'Steps for each day with your goal', period: true, needs: null },
  { kind: 'step-hours', title: 'Steps today by hour', text: 'When you walked today', period: false, needs: null },
  { kind: 'training', title: 'Training', text: 'Workouts, time, volume or sets', period: true, needs: 'training' },
  { kind: 'categories', title: 'Sets by category', text: 'Which muscles you trained', period: true, needs: null },
  { kind: 'exercise', title: 'Exercise progress', text: 'One exercise: 1RM, weight, reps and more', period: true, needs: 'exercise' },
  { kind: 'totals', title: 'Training totals', text: 'Workouts, time, sets and volume as numbers', period: true, needs: null },
  { kind: 'measurement', title: 'Body measurement', text: 'Weight, body fat or your own', period: true, needs: 'measurement' },
  { kind: 'bmi', title: 'BMI', text: 'BMI from your weigh-ins', period: true, needs: null },
  { kind: 'energy', title: 'Daily calories', text: 'BMI and the calories you need', period: false, needs: null },
  { kind: 'food', title: 'Food', text: 'Calories, protein, carbs, fat or fibre', period: true, needs: 'nutrient' },
  { kind: 'goals', title: 'Goals', text: 'This week and today', period: false, needs: null },
  { kind: 'records', title: 'Newest records', text: 'Your latest personal records', period: false, needs: null },
] as const
export type CardKind = (typeof CARD_KINDS)[number]['kind']

export interface DashboardCard {
  /** Unique within its dashboard. */
  id: number
  kind: CardKind
  period: CardPeriod
  size: CardSize
  /** A training measure, a nutrient or an exercise metric, by kind. */
  measure?: string
  exerciseId?: number
  /** Missing is body weight. */
  typeId?: number
}

export interface Dashboard {
  id: number
  name: string
  cards: DashboardCard[]
}

export const kindOf = (kind: CardKind) => CARD_KINDS.find((k) => k.kind === kind)!

const MEASURES: Partial<Record<CardKind, readonly string[]>> = {
  training: TRAINING_MEASURES.map((m) => m.value),
  food: NUTRIENTS.map((n) => n.key),
  exercise: Object.keys(METRIC_LABEL) as Metric[],
}

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0

export function newCard(kind: CardKind, cards: readonly DashboardCard[]): DashboardCard {
  const card: DashboardCard = { id: Math.max(0, ...cards.map((c) => c.id)) + 1, kind, period: '30', size: 'half' }
  // An exercise's metrics depend on its type, so its measure is chosen with the exercise.
  if (kind === 'training' || kind === 'food') card.measure = MEASURES[kind]![0]
  return card
}

/** Cards this version does not know are left out. */
export function sanitizeCards(raw: unknown): DashboardCard[] {
  const cards: DashboardCard[] = []
  for (const v of Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []) {
    const kind = CARD_KINDS.find((k) => k.kind === v?.kind)?.kind
    if (!kind) continue
    const card = newCard(kind, cards)
    if (isId(v.id) && !cards.some((c) => c.id === v.id)) card.id = v.id
    card.period = CARD_PERIODS.find((p) => p.value === v.period)?.value ?? card.period
    card.size = CARD_SIZES.find((s) => s.value === v.size)?.value ?? card.size
    if (typeof v.measure === 'string' && MEASURES[kind]?.includes(v.measure)) card.measure = v.measure
    if (kind === 'exercise') {
      if (!isId(v.exerciseId)) continue
      card.exerciseId = v.exerciseId
    }
    if (kind === 'measurement' && isId(v.typeId)) card.typeId = v.typeId
    cards.push(card)
  }
  return cards
}

/** The list with one item moved up or down; the same list at the ends. */
export function moved<T>(list: readonly T[], index: number, by: 1 | -1): T[] {
  const next = [...list]
  const [item] = next.splice(index, 1)
  if (item !== undefined) next.splice(Math.max(0, index + by), 0, item)
  return next
}
