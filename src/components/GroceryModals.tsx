import { useState, type FormEvent } from 'react'
import { parseMoney } from '../lib/text'
import { useStore } from '../store/StoreContext'
import type { GroceryItem } from '../types'
import Field from './Field'
import Modal from './Modal'

export function GroceryAddModal({ onClose }: { onClose: () => void }) {
  const { addGroceryItem } = useStore()
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Give the item a name.'
    if (!quantity.trim()) next.quantity = 'How many do we need? For example “2 heads”.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setBusy(true)
    try {
      await addGroceryItem(name.trim(), quantity.trim())
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Add grocery item" onClose={onClose}>
      <form className="modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <h2 className="modal__title">Add grocery item</h2>
        <Field id="gro-name" label="Item name" value={name} onChange={setName} error={errors.name} autoFocus />
        <Field
          id="gro-qty"
          label="Quantity"
          value={quantity}
          onChange={setQuantity}
          placeholder="2 heads"
          error={errors.quantity}
        />
        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}
        <div className="modal__actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            Add Item
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function BoughtModal({ item, onClose }: { item: GroceryItem; onClose: () => void }) {
  const { members, currentUser, markGroceryBought } = useStore()
  const [price, setPrice] = useState('')
  const [buyerId, setBuyerId] = useState(currentUser?.id ?? members[0]?.id ?? '')
  const [expiresAt, setExpiresAt] = useState('')
  const [personal, setPersonal] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const buyer = members.find((m) => m.id === buyerId)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseMoney(price)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      setErrors({ price: 'Enter a price like 4.99, or leave it blank.' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await markGroceryBought(item.id, { price: parsed, buyerId, expiresAt: expiresAt || null, personal })
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Mark ${item.name} as bought`} onClose={onClose}>
      <form className="modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <h2 className="modal__title">Bought {item.name}?</h2>
        <p className="modal__text">
          It moves to your inventory ({item.quantity}) and the cost is added to Expenses.
        </p>
        <Field
          id="bought-price"
          label="Price"
          value={price}
          onChange={setPrice}
          inputMode="decimal"
          placeholder="$4.99"
          hint="Optional. Leave blank to skip logging an expense."
          error={errors.price}
          autoFocus
        />
        <div className="field">
          <label htmlFor="bought-buyer">Who bought it?</label>
          <select id="bought-buyer" value={buyerId} onChange={(e) => setBuyerId(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.id === currentUser?.id ? ' (you)' : ''}
              </option>
            ))}
          </select>
        </div>
        {price.trim() !== '' && (
          <label className="check">
            <input type="checkbox" checked={personal} onChange={(e) => setPersonal(e.target.checked)} />
            Just for {buyer?.id === currentUser?.id ? 'me' : (buyer?.name ?? 'the buyer')} (don’t split with roommates)
          </label>
        )}
        <Field
          id="bought-expires"
          label="Expiration date"
          type="date"
          value={expiresAt}
          onChange={setExpiresAt}
          hint="Optional."
        />
        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}
        <div className="modal__actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            Move to Inventory
          </button>
        </div>
      </form>
    </Modal>
  )
}
