import { CalendarDate, getLocalTimeZone, type DateValue } from '@internationalized/date'

/** Convert between JS Date (local midnight) and @internationalized CalendarDate. */
export const toCalendarDate = (d: Date): CalendarDate => new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate())
export const fromDateValue = (d: DateValue): Date => d.toDate(getLocalTimeZone())

export interface DateRangeValue {
  start?: Date
  end?: Date
}

const two = (n: number) => String(n).padStart(2, '0')

/** The local calendar day as `YYYY-MM-DD`, the form the database uses. */
export const localDay = (d: Date = new Date()): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

/** Local midnight of a `YYYY-MM-DD` day. */
export function dayToDate(day: string): Date {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** The day `days` after (or, when negative, before) a `YYYY-MM-DD` day. */
export function addDays(day: string, days: number): string {
  const d = dayToDate(day)
  return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days))
}

/** ISO weekdays, 1 = Monday. */
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((label, i) => ({
  value: i + 1,
  label,
}))
