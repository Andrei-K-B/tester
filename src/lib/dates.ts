const MS_PER_DAY = 86_400_000

/** Items expiring within this many days get the "Expires Soon!" badge. */
export const EXPIRING_SOON_DAYS = 3

export const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Parses yyyy-mm-dd as a LOCAL date (new Date('2026-12-08') would be UTC and can shift a day). */
export function parseDateOnly(value: string): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toDateOnly(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export const todayDateOnly = (): string => toDateOnly(new Date())

/** yyyy-mm-dd plus n days (n may be negative). */
export function addDays(dateOnly: string, n: number): string {
  const d = parseDateOnly(dateOnly)
  d.setDate(d.getDate() + n)
  return toDateOnly(d)
}

/** The Monday on or before the given day. */
export function startOfWeek(dateOnly: string): string {
  const d = parseDateOnly(dateOnly)
  return addDays(dateOnly, -((d.getDay() + 6) % 7))
}

/** The 7 days (Mon..Sun) of the week starting on `monday`. */
export const weekDays = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i))

const shortDate = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

/** "Mon, Dec 14" */
export const formatShortDate = (dateOnly: string): string => shortDate.format(parseDateOnly(dateOnly))

/** "Dec 14" */
export const formatMonthDay = (dateOnly: string): string => monthDay.format(parseDateOnly(dateOnly))

/** "Mon, Dec 14 · Wed, Dec 16", or "Mon, Dec 14 + 3 more" for long lists. */
export function formatDayList(dates: string[], max = 3): string {
  const shown = dates.slice(0, max).map(formatShortDate).join(' · ')
  return dates.length > max ? `${shown} + ${dates.length - max} more` : shown
}

export function daysSince(iso: string, now = new Date()): number {
  return Math.round((startOfDay(now).getTime() - startOfDay(new Date(iso)).getTime()) / MS_PER_DAY)
}

export function daysUntil(dateOnly: string, now = new Date()): number {
  return Math.round((parseDateOnly(dateOnly).getTime() - startOfDay(now).getTime()) / MS_PER_DAY)
}

export function relativeAgo(iso: string): string {
  const n = daysSince(iso)
  if (n <= 0) return 'Today'
  if (n === 1) return '1 day ago'
  if (n < 14) return `${n} days ago`
  if (n < 60) return `${Math.floor(n / 7)} weeks ago`
  return `${Math.floor(n / 30)} months ago`
}

/** Bought a long time ago: the inventory card shows this in bold as a nudge to use it up. */
export const isOldPurchase = (iso: string): boolean => daysSince(iso) >= 14

export type ExpiryStatus = 'none' | 'ok' | 'soon' | 'expired'

export function expiryStatus(expiresAt: string | null): ExpiryStatus {
  if (!expiresAt) return 'none'
  const days = daysUntil(expiresAt)
  if (days < 0) return 'expired'
  if (days <= EXPIRING_SOON_DAYS) return 'soon'
  return 'ok'
}

export function isSameMonth(iso: string, now = new Date()): boolean {
  const d = new Date(iso)
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
}
