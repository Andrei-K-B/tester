import type { Member, Purchase } from '../types'
import { isSameMonth } from './dates'

// TODO(backend): this is computed on the client from local purchases. Once purchases live in MongoDB you can
// keep this function and feed it the fetched purchases, or move it server-side behind
// GET /api/households/:id/expenses?month=YYYY-MM and just render the response.

export interface MemberSummary {
  member: Member
  total: number
  /** 0..1 share of the household's monthly spend. */
  share: number
  percent: number
  /** Two most recent purchases this month. */
  recent: Purchase[]
  /** Positive: paid more than a fair share. Negative: paid less. */
  balance: number
}

export interface Settlement {
  from: Member
  to: Member
  amount: number
}

export interface ExpenseSummary {
  rows: MemberSummary[]
  total: number
  fairPercent: number
  settlements: Settlement[]
  /** Member who is furthest below a fair share (5+ points), or null when spending is balanced. */
  lowest: MemberSummary | null
}

export function summarizeExpenses(members: Member[], purchases: Purchase[], now = new Date()): ExpenseSummary {
  const monthly = purchases.filter((p) => isSameMonth(p.date, now))
  const total = monthly.reduce((sum, p) => sum + p.price, 0)
  const fair = members.length ? total / members.length : 0
  const fairPercent = members.length ? Math.round(100 / members.length) : 0

  const rows: MemberSummary[] = members.map((member) => {
    const mine = monthly.filter((p) => p.buyerId === member.id).sort((a, b) => b.date.localeCompare(a.date))
    const memberTotal = mine.reduce((sum, p) => sum + p.price, 0)
    const share = total > 0 ? memberTotal / total : 0
    return {
      member,
      total: memberTotal,
      share,
      percent: Math.round(share * 100),
      recent: mine.slice(0, 2),
      balance: memberTotal - fair,
    }
  })

  // Greedy settle-up: everyone pays an equal share of all groceries.
  const debtors = rows
    .filter((r) => r.balance < -0.005)
    .map((r) => ({ member: r.member, amount: -r.balance }))
    .sort((a, b) => b.amount - a.amount)
  const creditors = rows
    .filter((r) => r.balance > 0.005)
    .map((r) => ({ member: r.member, amount: r.balance }))
    .sort((a, b) => b.amount - a.amount)
  const settlements: Settlement[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount)
    if (pay >= 0.01) {
      settlements.push({ from: debtors[i].member, to: creditors[j].member, amount: Math.round(pay * 100) / 100 })
    }
    debtors[i].amount -= pay
    creditors[j].amount -= pay
    if (debtors[i].amount < 0.005) i++
    if (creditors[j].amount < 0.005) j++
  }

  let lowest: MemberSummary | null = null
  if (total > 0 && rows.length > 1) {
    const min = rows.reduce((a, b) => (b.total < a.total ? b : a))
    if (fairPercent - min.percent >= 5) lowest = min
  }

  return { rows, total, fairPercent, settlements, lowest }
}
