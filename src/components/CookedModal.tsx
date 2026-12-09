import { useState, type FormEvent } from 'react'
import { formatShortDate } from '../lib/dates'
import { normalizeName } from '../lib/text'
import { useStore } from '../store/StoreContext'
import type { CookedChange, InventoryItem, Meal } from '../types'
import Modal from './Modal'

interface Props {
  meal: Meal
  date: string
  onClose: () => void
}

type Outcome = 'left' | 'used'
interface Row {
  outcome: Outcome
  quantity: string
}

/** Asks what's left of each inventory item the meal used, then marks that day of the meal as cooked. */
export default function CookedModal({ meal, date, onClose }: Props) {
  const { inventory, markMealCooked } = useStore()

  // Inventory items matching the meal's ingredients by name (several items can match one ingredient).
  // Captured once on open, so a live refresh mid-edit doesn't reshuffle the rows being filled in.
  const [used] = useState<InventoryItem[]>(() => {
    const keys = new Set(meal.ingredients.map(normalizeName))
    return inventory.filter((i) => keys.has(normalizeName(i.name)))
  })
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(used.map((i) => [i.id, { outcome: 'left' as Outcome, quantity: i.quantity }])),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const setRow = (id: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const changes: CookedChange[] = []
    for (const item of used) {
      const row = rows[item.id]
      if (row.outcome === 'used') changes.push({ id: item.id, quantity: null })
      else if (!row.quantity.trim()) return setError(`Say how much ${item.name} is left, or mark it used up.`)
      else if (row.quantity.trim() !== item.quantity) changes.push({ id: item.id, quantity: row.quantity.trim() })
    }
    setError('')
    setBusy(true)
    try {
      await markMealCooked(meal.id, date, changes)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Modal title={`Cooked ${meal.name}`} onClose={onClose}>
      <form className="modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <h2 className="modal__title">Cooked {meal.name}?</h2>
        <p className="modal__text">
          {formatShortDate(date)}.{' '}
          {used.length > 0
            ? 'Update what’s left so the inventory stays accurate.'
            : 'None of its ingredients are in your inventory, so there’s nothing to update.'}
        </p>

        {used.length > 0 && (
          <ul className="cooked-list">
            {used.map((item) => {
              const row = rows[item.id]
              return (
                <li key={item.id} className="cooked-row">
                  <fieldset>
                    <legend className="cooked-row__name">
                      {item.name} <span className="cooked-row__qty">({item.quantity})</span>
                    </legend>
                    <div className="cooked-row__choices">
                      <label className="check">
                        <input
                          type="radio"
                          name={`outcome-${item.id}`}
                          checked={row.outcome === 'left'}
                          onChange={() => setRow(item.id, { outcome: 'left' })}
                        />
                        Some left
                      </label>
                      <label className="check">
                        <input
                          type="radio"
                          name={`outcome-${item.id}`}
                          checked={row.outcome === 'used'}
                          onChange={() => setRow(item.id, { outcome: 'used' })}
                        />
                        Used it all
                      </label>
                    </div>
                    {row.outcome === 'left' && (
                      <input
                        className="cooked-row__input"
                        aria-label={`How much ${item.name} is left`}
                        value={row.quantity}
                        maxLength={60}
                        onChange={(e) => setRow(item.id, { quantity: e.target.value })}
                      />
                    )}
                  </fieldset>
                </li>
              )
            })}
          </ul>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Mark as cooked'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
