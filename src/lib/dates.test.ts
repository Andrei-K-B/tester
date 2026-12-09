import { describe, expect, it } from 'vitest'
import { addDays, daysUntil, expiryStatus, formatDayList, formatShortDate, startOfWeek, weekDays } from './dates'

describe('week helpers', () => {
  it('finds the Monday of any day in the week', () => {
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07') // Monday
    expect(startOfWeek('2026-12-09')).toBe('2026-12-07') // Wednesday
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07') // Sunday belongs to the week before
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28') // across a year boundary
  })

  it('adds days across months, years and daylight-saving changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09') // US clocks change on Mar 8
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02') // and back on Nov 1
  })

  it('lists the seven days of a week', () => {
    expect(weekDays('2026-12-07')).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ])
  })
})

describe('formatting', () => {
  it('formats a day without shifting it to UTC', () => {
    expect(formatShortDate('2026-12-07')).toBe('Mon, Dec 7')
  })

  it('shortens long lists of days', () => {
    expect(formatDayList(['2026-12-07', '2026-12-09'])).toBe('Mon, Dec 7 · Wed, Dec 9')
    expect(formatDayList(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'])).toBe(
      'Mon, Dec 7 · Tue, Dec 8 · Wed, Dec 9 + 1 more',
    )
  })
})

describe('expiry', () => {
  const now = new Date(2026, 11, 8, 18) // evening, to catch off-by-one errors from UTC parsing

  it('counts whole days until a date', () => {
    expect(daysUntil('2026-12-08', now)).toBe(0)
    expect(daysUntil('2026-12-11', now)).toBe(3)
    expect(daysUntil('2026-12-07', now)).toBe(-1)
  })

  it('classifies expiry dates', () => {
    expect(expiryStatus(null)).toBe('none')
    expect(expiryStatus(addDays(new Date().toISOString().slice(0, 10), 30))).toBe('ok')
  })
})
