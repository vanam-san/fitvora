import type { AppSettings } from '@/config/settings'
import { addDays, dayToDate } from '@/lib/dates'
import { daysBetween } from '@/lib/history'

export type CheckInSettings = Pick<AppSettings, 'checkIn' | 'checkInDays' | 'checkInMode' | 'checkInStart'>

/** Any day the check-ins fall on; the others are whole intervals away from it. */
function anchor(s: CheckInSettings, lastWeighIn: string | null, today: string): string {
  const start = s.checkInStart || today
  return s.checkInMode === 'last' && lastWeighIn ? addDays(lastWeighIn, s.checkInDays) : start
}

/**
 * The check-in that is waiting to be done today, or null. It stays due until a weigh-in on or
 * after its day, or until the next one takes its place.
 */
export function dueCheckIn(s: CheckInSettings, lastWeighIn: string | null, today: string): string | null {
  if (!s.checkIn) return null
  const first = anchor(s, lastWeighIn, today)
  if (first > today) return null
  const late = daysBetween(first, today) - 1
  const due = addDays(today, -(late % s.checkInDays))
  return lastWeighIn && lastWeighIn >= due ? null : due
}

/** The next `count` moments to send a notification at, all after `now`. */
export function nextCheckIns(s: CheckInSettings, time: string, lastWeighIn: string | null, today: string, now: Date, count: number): Date[] {
  if (!s.checkIn) return []
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  const first = anchor(s, lastWeighIn, today)
  // Start at the last check-in up to today, so a long break does not mean counting through it.
  const late = first < today ? daysBetween(first, today) - 1 : 0
  let day = addDays(first, late - (late % s.checkInDays))
  const moments: Date[] = []
  while (moments.length < count) {
    const at = dayToDate(day)
    at.setHours(hours, minutes)
    if (at > now && !(lastWeighIn && lastWeighIn >= day)) moments.push(at)
    day = addDays(day, s.checkInDays)
  }
  return moments
}
