import { dayToDate } from '@/lib/dates'
import { formatDate, formatNumber } from '@/lib/format'
import type { BackupContents, ImportSummary } from '@/types/data'

const count = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`

function list(parts: string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

/** For example `12 workouts, 2 routines, 40 food entries and 1 measurement, up to Jan 4, 2027`. */
export function describeBackup(c: BackupContents): string {
  const parts = [
    count(c.workouts, 'workout'),
    count(c.routines, 'routine'),
    count(c.foodEntries, 'food entry', 'food entries'),
    count(c.measurements, 'measurement'),
    ...(c.stepDays ? [count(c.stepDays, 'day of steps', 'days of steps')] : []),
  ]
  return `${list(parts)}${c.lastDate ? `, up to ${formatDate(dayToDate(c.lastDate))}` : ''}`
}

const NAMES: [keyof ImportSummary, string, string?][] = [
  ['workouts', 'workout'],
  ['routines', 'routine'],
  ['exercises', 'exercise'],
  ['categories', 'category', 'categories'],
  ['foodEntries', 'food entry', 'food entries'],
  ['foods', 'food preset'],
  ['meals', 'meal preset'],
  ['measurements', 'measurement'],
  ['measurementTypes', 'kind of measurement', 'kinds of measurement'],
  ['goals', 'goal'],
  ['stepDays', 'day of steps', 'days of steps'],
  ['profile', 'profile'],
  ['weeklyPlan', 'weekly plan'],
]

/** What an import adds, or an empty text when everything is on the phone already. */
export function describeImport(summary: ImportSummary): string {
  return list(NAMES.filter(([key]) => summary[key].added > 0).map(([key, one, many]) => count(summary[key].added, one, many)))
}
