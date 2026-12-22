const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** Human-readable relative time such as "5 minutes ago" or "yesterday". */
export function formatRelativeTime(date: Date | string, now = new Date(), locale = 'en'): string {
  const target = typeof date === 'string' ? new Date(date) : date
  const seconds = Math.round((target.getTime() - now.getTime()) / 1000)
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit)
  }
  return rtf.format(0, 'second')
}

/** Whole seconds as a clock: `1:30`, or `1:05:00` from an hour up. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const two = (n: number) => String(n).padStart(2, '0')
  const minutes = Math.floor(s / 60)
  if (minutes < 60) return `${minutes}:${two(s % 60)}`
  return `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(s % 60)}`
}

/**
 * Seconds from a typed time. The last two digits are seconds, the two before them minutes and
 * the rest hours, with or without colons: `130` and `1:30` are both 90. Null when unreadable.
 */
export function parseDuration(text: string): number | null {
  const t = text.trim()
  if (/^\d{1,3}(:\d{1,2}){1,2}$/.test(t)) return t.split(':').reduce((total, part) => total * 60 + Number(part), 0)
  if (!/^\d{1,7}$/.test(t)) return null
  const digits = Number(t)
  return Math.floor(digits / 10_000) * 3600 + (Math.floor(digits / 100) % 100) * 60 + (digits % 100)
}
