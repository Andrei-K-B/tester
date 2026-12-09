import { describe, expect, it } from 'vitest'
import type { Member, Purchase, Settlement } from '../types'
import { isPersonal, memberBalances, summarizeExpenses } from './expenses'

const member = (id: string): Member => ({ id, name: id.toUpperCase(), color: '#fff' })
const [a, b, c] = ['a', 'b', 'c'].map(member)
const NOW = new Date(2026, 11, 15, 12) // Dec 15 2026, local time

let n = 0
function purchase(buyerId: string, price: number, splitAmong: string[], date = new Date(2026, 11, 10, 12)): Purchase {
  return { id: `p${++n}`, itemName: 'Item', price, buyerId, splitAmong, date: date.toISOString() }
}
function payment(fromId: string, toId: string, amount: number): Settlement {
  return { id: `s${++n}`, fromId, toId, amount, date: NOW.toISOString(), createdById: fromId }
}

describe('memberBalances', () => {
  it('credits the buyer and splits the cost equally', () => {
    const bal = memberBalances([purchase('a', 30, ['a', 'b', 'c'])], [])
    expect(bal.get('a')).toBeCloseTo(20)
    expect(bal.get('b')).toBeCloseTo(-10)
    expect(bal.get('c')).toBeCloseTo(-10)
  })

  it('ignores personal purchases and applies payments', () => {
    const bal = memberBalances([purchase('a', 30, ['a', 'b', 'c']), purchase('b', 10, ['b'])], [payment('b', 'a', 10)])
    expect(bal.get('a')).toBeCloseTo(10)
    expect(bal.get('b')).toBeCloseTo(0)
    expect(bal.get('c')).toBeCloseTo(-10)
  })

  it('keeps each purchase split among the people it was logged for', () => {
    // c joined after this purchase, so it is split between a and b only
    const bal = memberBalances([purchase('a', 20, ['a', 'b'])], [])
    expect(bal.get('b')).toBeCloseTo(-10)
    expect(bal.get('c')).toBeUndefined()
  })
})

describe('summarizeExpenses', () => {
  it('suggests the payments that even out balances', () => {
    const s = summarizeExpenses([a, b, c], [purchase('a', 30, ['a', 'b', 'c'])], [payment('b', 'a', 10)], NOW)
    expect(s.payments).toEqual([{ from: c, to: a, amount: 10 }])
    expect(s.rows.map((r) => r.balance)).toEqual([10, 0, -10])
  })

  it('suggests nothing once everyone has paid up', () => {
    const s = summarizeExpenses(
      [a, b],
      [purchase('a', 20, ['a', 'b'])],
      [payment('b', 'a', 10)],
      NOW,
    )
    expect(s.payments).toEqual([])
  })

  it('counts only this month’s shared purchases in the monthly totals', () => {
    const lastMonth = new Date(2026, 10, 20, 12)
    const s = summarizeExpenses(
      [a, b],
      [purchase('a', 40, ['a', 'b']), purchase('b', 99, ['b']), purchase('b', 60, ['a', 'b'], lastMonth)],
      [],
      NOW,
    )
    expect(s.total).toBe(40)
    expect(s.rows[0]).toMatchObject({ total: 40, percent: 100 })
    expect(s.rows[1]).toMatchObject({ total: 0, percent: 0 })
    // ...but balances cover all time: a +20 - 30 = -10, b -20 + 30 = +10
    expect(s.rows.map((r) => r.balance)).toEqual([-10, 10])
    expect(s.payments).toEqual([{ from: a, to: b, amount: 10 }])
  })

  it('never suggests paying someone who left', () => {
    const s = summarizeExpenses([a], [purchase('gone', 20, ['gone', 'a'])], [], NOW)
    expect(s.rows[0].balance).toBe(-10)
    expect(s.payments).toEqual([])
  })

  it('rounds suggested payments to cents', () => {
    const s = summarizeExpenses([a, b, c], [purchase('a', 10, ['a', 'b', 'c'])], [], NOW)
    expect(s.payments.map((p) => p.amount)).toEqual([3.33, 3.33])
  })
})

describe('isPersonal', () => {
  it('is true only when the buyer alone shares the cost', () => {
    expect(isPersonal(purchase('a', 5, ['a']))).toBe(true)
    expect(isPersonal(purchase('a', 5, ['b']))).toBe(false)
    expect(isPersonal(purchase('a', 5, ['a', 'b']))).toBe(false)
  })
})
