import { parseDay } from '@/lib/history'
import { ONE_REP_MAX_FORMULAS, type OneRepMaxFormula } from '@/lib/oneRepMax'
import { DEFAULT_BAR, DEFAULT_PLATES, MAX_BAR, PLATE_SIZES } from '@/lib/plates'
import { DISTANCE_UNITS, WEIGHT_UNITS, type DistanceUnit, type WeightUnit } from '@/lib/units'

export const LOCALES = [
  { id: 'en-US', label: 'English (United States)' },
  { id: 'en-GB', label: 'English (United Kingdom)' },
  { id: 'de-DE', label: 'Deutsch (Deutschland)' },
  { id: 'fr-FR', label: 'Français (France)' },
  { id: 'es-ES', label: 'Español (España)' },
  { id: 'hi-IN', label: 'हिन्दी (भारत)' },
  { id: 'ja-JP', label: '日本語 (日本)' },
] as const
export type LocaleId = (typeof LOCALES)[number]['id']

export const START_PAGES = [
  { path: '/', label: 'Today' },
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/history', label: 'History' },
  { path: '/progress', label: 'Progress' },
  { path: '/body', label: 'Body' },
] as const

export type MotionPreference = 'system' | 'reduce' | 'full'

export interface AppSettings {
  locale: LocaleId
  weekStartsOn: 0 | 1
  timeFormat: '12h' | '24h'
  startPage: string
  motion: MotionPreference
  confirmDeletes: boolean
  weightUnit: WeightUnit
  distanceUnit: DistanceUnit
  /** Rest used when a routine does not set its own, in seconds. */
  restSeconds: number
  restAutoStart: boolean
  restVibrate: boolean
  restSound: boolean
  restNotify: boolean
  /** Notification on the training days of the weekly plan. */
  planReminder: boolean
  /** Local time of that notification, `HH:MM`. */
  planReminderTime: string
  /** Ask for the body weight every `checkInDays` days (PROJECT_SHEET D6). */
  checkIn: boolean
  checkInDays: number
  /** Count from the last weigh-in, or from `checkInStart` whatever was logged. */
  checkInMode: 'last' | 'fixed'
  /** First check-in, `YYYY-MM-DD`; also used until there is a weigh-in. Empty until turned on. */
  checkInStart: string
  /** Local time of its notification, `HH:MM`. */
  checkInTime: string
  oneRepMaxFormula: OneRepMaxFormula
  /** Weight of the empty bar, in each unit itself (PROJECT_SHEET D4). */
  bar: Record<WeightUnit, number>
  /** Available plate sizes, heaviest first, in each unit itself. */
  plates: Record<WeightUnit, number[]>
}

export const REST_SECONDS = { min: 15, max: 3600, step: 15 } as const
export const CHECK_IN_DAYS = { min: 1, max: 90 } as const

export const SETTINGS_STORAGE_KEY = 'fitvora:settings'
/** Set once first-run setup is finished or skipped. Kept apart so "Reset settings" does not clear it. */
export const SETUP_STORAGE_KEY = 'fitvora:setup-done'
/** The day the weight check-in was last put off with "Later". */
export const CHECK_IN_LATER_KEY = 'fitvora:check-in-later'

export const DEFAULT_SETTINGS: AppSettings = {
  locale: 'en-US',
  weekStartsOn: 1,
  timeFormat: '24h',
  startPage: '/',
  motion: 'system',
  confirmDeletes: true,
  weightUnit: 'kg',
  distanceUnit: 'km',
  restSeconds: 90,
  restAutoStart: true,
  restVibrate: true,
  restSound: true,
  restNotify: true,
  planReminder: false,
  planReminderTime: '07:00',
  checkIn: false,
  checkInDays: 7,
  checkInMode: 'last',
  checkInStart: '',
  checkInTime: '07:00',
  oneRepMaxFormula: 'epley',
  bar: { ...DEFAULT_BAR },
  plates: { kg: [...DEFAULT_PLATES.kg], lb: [...DEFAULT_PLATES.lb] },
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

export const isRestSeconds = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= REST_SECONDS.min && (v as number) <= REST_SECONDS.max

export const isCheckInDays = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= CHECK_IN_DAYS.min && (v as number) <= CHECK_IN_DAYS.max

export const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

export const isBarWeight = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= MAX_BAR

/** Validate persisted settings field by field; unknown or invalid values fall back to defaults. */
export function sanitizeSettings(raw: unknown): AppSettings {
  const v = isObject(raw) ? raw : {}
  const d = DEFAULT_SETTINGS
  const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)
  const bars = isObject(v.bar) ? v.bar : {}
  const bar = (unit: WeightUnit): number => {
    const value = bars[unit]
    return isBarWeight(value) ? value : d.bar[unit]
  }
  const saved = isObject(v.plates) ? v.plates : {}
  const plates = (unit: WeightUnit): number[] => {
    const list = saved[unit]
    return Array.isArray(list) ? PLATE_SIZES[unit].filter((size) => list.includes(size)) : [...d.plates[unit]]
  }
  return {
    locale: LOCALES.some((l) => l.id === v.locale) ? (v.locale as LocaleId) : d.locale,
    weekStartsOn: v.weekStartsOn === 0 || v.weekStartsOn === 1 ? v.weekStartsOn : d.weekStartsOn,
    timeFormat: v.timeFormat === '12h' || v.timeFormat === '24h' ? v.timeFormat : d.timeFormat,
    startPage: START_PAGES.some((p) => p.path === v.startPage) ? (v.startPage as string) : d.startPage,
    motion: v.motion === 'reduce' || v.motion === 'full' || v.motion === 'system' ? v.motion : d.motion,
    confirmDeletes: bool(v.confirmDeletes, d.confirmDeletes),
    weightUnit: WEIGHT_UNITS.find((u) => u === v.weightUnit) ?? d.weightUnit,
    distanceUnit: DISTANCE_UNITS.find((u) => u === v.distanceUnit) ?? d.distanceUnit,
    restSeconds: isRestSeconds(v.restSeconds) ? v.restSeconds : d.restSeconds,
    restAutoStart: bool(v.restAutoStart, d.restAutoStart),
    restVibrate: bool(v.restVibrate, d.restVibrate),
    restSound: bool(v.restSound, d.restSound),
    restNotify: bool(v.restNotify, d.restNotify),
    planReminder: bool(v.planReminder, d.planReminder),
    planReminderTime: isTime(v.planReminderTime) ? v.planReminderTime : d.planReminderTime,
    checkIn: bool(v.checkIn, d.checkIn),
    checkInDays: isCheckInDays(v.checkInDays) ? v.checkInDays : d.checkInDays,
    checkInMode: v.checkInMode === 'fixed' || v.checkInMode === 'last' ? v.checkInMode : d.checkInMode,
    checkInStart: parseDay(v.checkInStart) ?? d.checkInStart,
    checkInTime: isTime(v.checkInTime) ? v.checkInTime : d.checkInTime,
    oneRepMaxFormula: ONE_REP_MAX_FORMULAS.find((f) => f.id === v.oneRepMaxFormula)?.id ?? d.oneRepMaxFormula,
    bar: { kg: bar('kg'), lb: bar('lb') },
    plates: { kg: plates('kg'), lb: plates('lb') },
  }
}
