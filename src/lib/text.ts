/** Lower-cases and crudely singularises so "Eggs" matches "Egg" and "Green Beans" matches "green bean". */
export function normalizeName(name: string): string {
  const s = name.trim().toLowerCase().replace(/\s+/g, ' ')
  return s.length > 3 && s.endsWith('s') && !s.endsWith('ss') ? s.slice(0, -1) : s
}

export function titleCase(value: string): string {
  return value
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const formatMoney = (n: number): string => usd.format(n)

/** Blank -> null (no price). Invalid -> NaN. Accepts "$2.39". */
export function parseMoney(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, '')
  if (cleaned === '') return null
  return /^\d*\.?\d+$|^\d+\.$/.test(cleaned) ? Number(cleaned) : Number.NaN
}

export const SHORT_DAY: Record<string, string> = {
  Monday: 'Mon',
  Tuesday: 'Tues',
  Wednesday: 'Wed',
  Thursday: 'Thur',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
}
