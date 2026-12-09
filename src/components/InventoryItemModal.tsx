import { useState, type FormEvent } from 'react'
import { parseMoney } from '../lib/text'
import { useStore } from '../store/StoreContext'
import type { InventoryItem } from '../types'
import Field from './Field'
import Modal from './Modal'

interface Props {
  /** Pass an item to edit it; omit to add a new one. */
  item?: InventoryItem
  onClose: () => void
  onDelete?: () => void
}

export default function InventoryItemModal({ item, onClose, onDelete }: Props) {
  const { addInventoryItem, updateInventoryItem } = useStore()
  const [name, setName] = useState(item?.name ?? '')
  const [quantity, setQuantity] = useState(item?.quantity ?? '')
  const [expiresAt, setExpiresAt] = useState(item?.expiresAt ?? '')
  const [price, setPrice] = useState('')
  const [personal, setPersonal] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    const parsedPrice = parseMoney(price)
    if (!name.trim()) next.name = 'Give the item a name.'
    if (!quantity.trim()) next.quantity = 'How much is there? For example “2 heads”.'
    if (!item && parsedPrice !== null && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      next.price = 'Enter a price like 2.39, or leave it blank.'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      if (item) {
        await updateInventoryItem(item.id, {
          name: name.trim(),
          quantity: quantity.trim(),
          expiresAt: expiresAt || null,
        })
      } else {
        await addInventoryItem({
          name: name.trim(),
          quantity: quantity.trim(),
          expiresAt: expiresAt || null,
          price: parsedPrice,
          personal,
        })
      }
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  const title = item ? 'Edit item' : 'Add item'

  return (
    <Modal title={title} onClose={onClose}>
      <form className="modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <h2 className="modal__title">{title}</h2>
        <Field id="item-name" label="Item name" value={name} onChange={setName} error={errors.name} autoFocus />
        <Field
          id="item-quantity"
          label="Quantity"
          value={quantity}
          onChange={setQuantity}
          placeholder="2 heads"
          error={errors.quantity}
        />
        <Field
          id="item-expires"
          label="Expiration date"
          type="date"
          value={expiresAt}
          onChange={setExpiresAt}
          hint="Optional. We’ll warn you a few days before."
        />
        {!item && (
          <Field
            id="item-price"
            label="Price"
            value={price}
            onChange={setPrice}
            inputMode="decimal"
            placeholder="$2.39"
            hint="Optional. Adds the purchase to your Expenses."
            error={errors.price}
          />
        )}
        {!item && price.trim() !== '' && (
          <label className="check">
            <input type="checkbox" checked={personal} onChange={(e) => setPersonal(e.target.checked)} />
            Just for me (don’t split with roommates)
          </label>
        )}
        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}
        <div className="modal__actions">
          {item && onDelete && (
            <button type="button" className="btn btn--danger-ghost" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {item ? 'Save Changes' : 'Add Item'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
