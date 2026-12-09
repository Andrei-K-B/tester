import { useMemo, useState } from 'react'
import ConfirmModal from '../components/ConfirmModal'
import ExpiryBadge from '../components/ExpiryBadge'
import { TrashIcon } from '../components/Icons'
import InventoryItemModal from '../components/InventoryItemModal'
import { daysUntil, expiryStatus, formatDayList, isOldPurchase, relativeAgo, todayDateOnly } from '../lib/dates'
import { normalizeName } from '../lib/text'
import { useStore } from '../store/StoreContext'
import type { InventoryItem } from '../types'

type SortKey = 'expiry' | 'name' | 'recent'

export default function InventoryPage() {
  const { inventory, meals, memberName, deleteInventoryItem } = useStore()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('expiry')
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null)
  const [deleting, setDeleting] = useState<InventoryItem | null>(null)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = inventory.filter((i) => i.name.toLowerCase().includes(q))
    return list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'recent') return b.boughtAt.localeCompare(a.boughtAt)
      // soonest expiry first; items without a date go last
      const da = a.expiresAt ? daysUntil(a.expiresAt) : Infinity
      const db = b.expiresAt ? daysUntil(b.expiresAt) : Infinity
      return da - db
    })
  }, [inventory, query, sort])

  /** Upcoming, not-yet-cooked meals that use this item, matched by ingredient name. */
  function mealsFor(item: InventoryItem) {
    const key = normalizeName(item.name)
    const today = todayDateOnly()
    return meals
      .filter((m) => m.ingredients.some((ing) => normalizeName(ing) === key))
      .map((m) => ({ meal: m, upcoming: m.dates.filter((d) => d >= today && !m.cooked.includes(d)) }))
      .filter((x) => x.upcoming.length > 0)
  }

  return (
    <>
      <h1 className="sr-only">Inventory</h1>
      <div className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Type here to search…"
          aria-label="Search inventory"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="sort">
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="expiry">Expiring soonest</option>
            <option value="name">Name (A–Z)</option>
            <option value="recent">Recently bought</option>
          </select>
        </label>
        <button type="button" className="btn btn--primary" onClick={() => setEditing('new')}>
          Add Item
        </button>
      </div>

      {inventory.length === 0 ? (
        <div className="empty">
          <h2>Your pantry is empty</h2>
          <p>Add what’s in the fridge so your roommates know what’s already covered.</p>
          <button type="button" className="btn btn--primary" onClick={() => setEditing('new')}>
            Add your first item
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <h2>No matches for “{query}”</h2>
          <p>Check the spelling, or add it as a new item.</p>
        </div>
      ) : (
        <ul className="card-grid">
          {visible.map((item) => {
            const assigned = mealsFor(item)
            return (
              <li key={item.id} className="card item-card">
                <div className="item-card__badge">
                  <ExpiryBadge status={expiryStatus(item.expiresAt)} />
                </div>
                <h2 className="item-card__title">
                  <button type="button" className="link-btn" onClick={() => setEditing(item)}>
                    {item.name}
                  </button>
                </h2>
                <p>Quantity: {item.quantity}</p>
                <p>
                  Bought: {isOldPurchase(item.boughtAt) ? <strong>{relativeAgo(item.boughtAt)}</strong> : relativeAgo(item.boughtAt)}
                </p>
                <p>Owner: {memberName(item.ownerId)}</p>
                <div className="item-card__meals">
                  {assigned.length === 0 ? (
                    <p>Not planned for any upcoming meal</p>
                  ) : (
                    <>
                      <p>Assigned to meal:</p>
                      {assigned.slice(0, 2).map(({ meal, upcoming }) => (
                        <p key={meal.id}>
                          “{meal.name}” - {formatDayList(upcoming, 2)}
                        </p>
                      ))}
                      {assigned.length > 2 && <p>+{assigned.length - 2} more</p>}
                    </>
                  )}
                </div>
                <div className="item-card__actions">
                  <button type="button" className="btn btn--small btn--ghost" onClick={() => setEditing(item)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    aria-label={`Delete ${item.name}`}
                    onClick={() => setDeleting(item)}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <InventoryItemModal
          item={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing === 'new'
              ? undefined
              : () => {
                  setDeleting(editing)
                  setEditing(null)
                }
          }
        />
      )}
      {deleting && (
        <ConfirmModal
          title={`Delete ${deleting.name}?`}
          message="It will be removed from your shared inventory. Past expenses stay in your totals."
          confirmLabel="Delete item"
          onConfirm={() => deleteInventoryItem(deleting.id)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}
