import { useMemo, useState } from 'react'
import { formatMonthDay, toDateOnly } from '../lib/dates'
import { summarizeExpenses, type SuggestedPayment } from '../lib/expenses'
import { formatMoney } from '../lib/text'
import { useStore } from '../store/StoreContext'

function balanceText(balance: number): string {
  if (balance > 0.005) return `is owed ${formatMoney(balance)}`
  if (balance < -0.005) return `owes ${formatMoney(-balance)}`
  return 'is square'
}

export default function ExpensesPage() {
  const { members, purchases, settlements, currentUser, household, memberName, addSettlement, deleteSettlement, showToast } =
    useStore()
  const summary = useMemo(() => summarizeExpenses(members, purchases, settlements), [members, purchases, settlements])
  const month = new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })
  const [busy, setBusy] = useState<string | null>(null)
  const me = currentUser?.id
  const recentPayments = settlements.slice(0, 5)

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key)
    try {
      await action()
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Something went wrong. Please try again.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const payKey = (p: SuggestedPayment) => `pay-${p.from.id}-${p.to.id}`

  const slices: string[] = []
  let acc = 0
  for (const row of summary.rows) {
    const start = acc
    acc += row.share * 100
    slices.push(`${row.member.color} ${start}% ${acc}%`)
  }
  const pie = summary.total > 0 ? `conic-gradient(${slices.join(', ')})` : '#e3e3e3'
  const pieLabel =
    summary.total > 0
      ? `Pie chart of spending: ${summary.rows.map((r) => `${r.member.name} ${r.percent}%`).join(', ')}`
      : 'Empty pie chart: no purchases yet'

  return (
    <>
      <h1 className="sr-only">Expenses</h1>
      <div className="expenses">
        <div className="expenses__main">
          <div className="card breakdown-title">
            <h2>Household Breakdown</h2>
            <p>
              {month} · {formatMoney(summary.total)} total
            </p>
          </div>

          <ul className="member-grid">
            {summary.rows.map((row) => {
              const low = summary.total > 0 && summary.fairPercent - row.percent >= 5
              return (
                <li key={row.member.id} className="card member-card">
                  <h3 className="member-pill" style={{ background: row.member.color }}>
                    {row.member.name}
                    {row.member.id === currentUser?.id ? ' (you)' : ''}
                  </h3>
                  <p className="member-card__label">Recent Purchases:</p>
                  <p>{row.recent.length > 0 ? row.recent.map((p) => p.itemName).join(', ') : 'None yet'}</p>
                  <p className="member-card__label">Monthly Total:</p>
                  <p>
                    {formatMoney(row.total)} |{' '}
                    <span className={low ? 'pct pct--low' : 'pct'} title={low ? 'Below an equal share' : undefined}>
                      {row.percent}%
                    </span>
                  </p>
                  <p className="member-card__label">Balance:</p>
                  <p className={row.balance < -0.005 ? 'balance balance--owes' : 'balance'}>{balanceText(row.balance)}</p>
                </li>
              )
            })}
          </ul>

          <section className="card settle" aria-labelledby="settle-title">
            <h2 id="settle-title">Settle up</h2>
            {summary.payments.length === 0 ? (
              <p>{purchases.length > 0 ? 'Everyone is square.' : 'Nothing to settle yet.'}</p>
            ) : (
              <ul className="settle__list">
                {summary.payments.map((p) => (
                  <li key={payKey(p)} className="settle__row">
                    <span>
                      <strong>{p.from.name}</strong> pays <strong>{p.to.name}</strong> {formatMoney(p.amount)}
                    </span>
                    {(p.from.id === me || p.to.id === me) && (
                      <button
                        type="button"
                        className="btn btn--small btn--primary"
                        disabled={busy !== null}
                        onClick={() => void run(payKey(p), () => addSettlement(p.from.id, p.to.id, p.amount))}
                      >
                        {busy === payKey(p) ? 'Saving…' : 'Mark as paid'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {recentPayments.length > 0 && (
              <>
                <h3 className="settle__subtitle">Recent payments</h3>
                <ul className="settle__list">
                  {recentPayments.map((s) => (
                    <li key={s.id} className="settle__row settle__row--muted">
                      <span>
                        {memberName(s.fromId)} paid {memberName(s.toId)} {formatMoney(s.amount)} ·{' '}
                        {formatMonthDay(toDateOnly(new Date(s.date)))}
                      </span>
                      {(s.fromId === me || s.toId === me) && (
                        <button
                          type="button"
                          className="btn btn--small btn--ghost"
                          disabled={busy !== null}
                          onClick={() => void run(s.id, () => deleteSettlement(s.id))}
                        >
                          {busy === s.id ? 'Undoing…' : 'Undo'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="settle__note">
              Each purchase is split equally among everyone in the household when it was logged. Personal purchases
              aren’t split. Only the two people in a payment can mark it paid or undo it.
            </p>
          </section>
        </div>

        <aside className="expenses__side">
          <div className="card viz">
            <h2>Visualization</h2>
            <div className="pie" style={{ background: pie }} role="img" aria-label={pieLabel} />
            <ul className="legend">
              {summary.rows.map((row) => (
                <li key={row.member.id}>
                  <span className="legend__swatch" style={{ background: row.member.color }} aria-hidden="true" />
                  {row.member.name} {row.percent}%
                </li>
              ))}
            </ul>
          </div>

          <div className="card insight" role="status">
            {summary.total === 0 ? (
              <p>Log a shared purchase from Inventory or Grocery to see how costs split this month.</p>
            ) : members.length < 2 ? (
              <p>
                You’re the only one here. Invite roommates with code <strong>{household?.inviteCode}</strong>.
              </p>
            ) : summary.lowest ? (
              <p>
                <strong>{summary.lowest.member.name}</strong> should contribute more next grocery run
              </p>
            ) : (
              <p>Spending is balanced this month. Nice work.</p>
            )}
          </div>
        </aside>
      </div>
    </>
  )
}
