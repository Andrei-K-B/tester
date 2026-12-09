import { useMemo } from 'react'
import { summarizeExpenses } from '../lib/expenses'
import { formatMoney } from '../lib/text'
import { useStore } from '../store/StoreContext'

export default function ExpensesPage() {
  const { members, purchases, currentUser, household } = useStore()
  // TODO(backend): swap for data from GET /api/households/:id/expenses (or keep this and pass fetched purchases).
  const summary = useMemo(() => summarizeExpenses(members, purchases), [members, purchases])
  const month = new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })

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
                </li>
              )
            })}
          </ul>

          <section className="card settle" aria-labelledby="settle-title">
            <h2 id="settle-title">Settle up</h2>
            {summary.settlements.length === 0 ? (
              <p>{summary.total > 0 ? 'Everyone is square this month.' : 'Nothing to settle yet.'}</p>
            ) : (
              <ul>
                {summary.settlements.map((s) => (
                  <li key={`${s.from.id}-${s.to.id}`}>
                    <strong>{s.from.name}</strong> pays <strong>{s.to.name}</strong> {formatMoney(s.amount)}
                  </li>
                ))}
              </ul>
            )}
            <p className="settle__note">Based on splitting every grocery purchase equally.</p>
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
              <p>Log a purchase from Inventory or Grocery to see how costs split.</p>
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
