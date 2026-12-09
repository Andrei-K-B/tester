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

export function isoDaysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

export function dateOnlyInDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return toDateOnly(d)
}

/** Like isoDaysAgo but never leaves the current month, so seed expenses always count as "this month". */
export function isoDaysAgoThisMonth(n: number): string {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - n), 12).toISOString()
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
