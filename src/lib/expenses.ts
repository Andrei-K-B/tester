import type { Member, Purchase, Settlement } from '../types'
import { isSameMonth } from './dates'

export interface MemberSummary {
  member: Member
  /** What they spent on shared groceries this month. */
  total: number
  /** 0..1 share of the household's shared spend this month. */
  share: number
  percent: number
  /** Two most recent shared purchases this month. */
  recent: Purchase[]
  /** All time, after recorded payments. Positive: owed money. Negative: owes money. */
  balance: number
}

/** "from pays to amount" to even out balances. */
export interface SuggestedPayment {
  from: Member
  to: Member
  amount: number
}

export interface ExpenseSummary {
  rows: MemberSummary[]
  /** Shared spend this month. */
  total: number
  fairPercent: number
  payments: SuggestedPayment[]
  /** Member who is furthest below a fair share (5+ points), or null when spending is balanced. */
  lowest: MemberSummary | null
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** A purchase only the buyer pays for doesn't count towards shared spending. */
export const isPersonal = (p: Purchase): boolean =>
  p.splitAmong.length === 1 && p.splitAmong[0] === p.buyerId

/**
 * Balances: every purchase is split equally among the members in its `splitAmong` (fixed when it was
 * logged), and each recorded payment moves money from payer to payee. Only current members are shown.
 */
export function memberBalances(purchases: Purchase[], settlements: Settlement[]): Map<string, number> {
  const balance = new Map<string, number>()
  const add = (id: string, n: number) => balance.set(id, (balance.get(id) ?? 0) + n)
  for (const p of purchases) {
    if (p.splitAmong.length === 0) continue
    add(p.buyerId, p.price)
    const share = p.price / p.splitAmong.length
    for (const id of p.splitAmong) add(id, -share)
  }
  for (const s of settlements) {
    add(s.fromId, s.amount)
    add(s.toId, -s.amount)
  }
  return balance
}

export function summarizeExpenses(
  members: Member[],
  purchases: Purchase[],
  settlements: Settlement[],
  now = new Date(),
): ExpenseSummary {
  const monthly = purchases.filter((p) => !isPersonal(p) && isSameMonth(p.date, now))
  const total = monthly.reduce((sum, p) => sum + p.price, 0)
  const fairPercent = members.length ? Math.round(100 / members.length) : 0
  const balances = memberBalances(purchases, settlements)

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
      balance: round2(balances.get(member.id) ?? 0),
    }
  })

  // Greedy settle-up between current members: biggest debtor pays biggest creditor first.
  const debtors = rows
    .filter((r) => r.balance < -0.005)
    .map((r) => ({ member: r.member, amount: -r.balance }))
    .sort((a, b) => b.amount - a.amount)
  const creditors = rows
    .filter((r) => r.balance > 0.005)
    .map((r) => ({ member: r.member, amount: r.balance }))
    .sort((a, b) => b.amount - a.amount)
  const payments: SuggestedPayment[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount)
    if (pay >= 0.01) payments.push({ from: debtors[i].member, to: creditors[j].member, amount: round2(pay) })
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

  return { rows, total, fairPercent, payments, lowest }
}
