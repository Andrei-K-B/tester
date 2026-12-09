import { useMemo, useState } from 'react'
import ConfirmModal from '../components/ConfirmModal'
import { BoughtModal, GroceryAddModal } from '../components/GroceryModals'
import { CartIcon, InfoIcon, TrashIcon, CloseIcon } from '../components/Icons'
import { useStore } from '../store/StoreContext'
import type { GroceryItem } from '../types'

export default function GroceryPage() {
  const { grocery, groceryNotice, dismissGroceryNotice, memberName, deleteGroceryItem } = useStore()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [buying, setBuying] = useState<GroceryItem | null>(null)
  const [deleting, setDeleting] = useState<GroceryItem | null>(null)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return grocery.filter((g) => g.name.toLowerCase().includes(q))
  }, [grocery, query])

  return (
    <>
      <h1 className="sr-only">Grocery list</h1>
      <div className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Type here to search…"
          aria-label="Search grocery list"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>
          Add Item
        </button>
      </div>

      {groceryNotice && (
        <div className="notice" role="status">
          <InfoIcon size={16} />
          <span>{groceryNotice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss message" onClick={dismissGroceryNotice}>
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {grocery.length === 0 ? (
        <div className="empty">
          <h2>Nothing to buy right now</h2>
          <p>Plan a meal and anything you’re missing shows up here, or add items yourself.</p>
          <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>
            Add an item
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <h2>No matches for “{query}”</h2>
          <p>Check the spelling, or add it to the list.</p>
        </div>
      ) : (
        <ul className="card-grid">
          {visible.map((item) => (
            <li key={item.id} className="card item-card grocery-card">
              <div className="grocery-card__actions">
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  aria-label={`Remove ${item.name} from the list`}
                  onClick={() => setDeleting(item)}
                >
                  <TrashIcon />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--success"
                  aria-label={`Mark ${item.name} as bought`}
                  onClick={() => setBuying(item)}
                >
                  <CartIcon />
                </button>
              </div>
              <h2 className="item-card__title">{item.name}</h2>
              <p>Quantity: {item.quantity}</p>
              <p>Added by: {memberName(item.addedBy)}</p>
            </li>
          ))}
        </ul>
      )}

      {adding && <GroceryAddModal onClose={() => setAdding(false)} />}
      {buying && <BoughtModal item={buying} onClose={() => setBuying(null)} />}
      {deleting && (
        <ConfirmModal
          title={`Remove ${deleting.name}?`}
          message="It will come off the shared grocery list."
          confirmLabel="Remove item"
          onConfirm={() => deleteGroceryItem(deleting.id)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}
