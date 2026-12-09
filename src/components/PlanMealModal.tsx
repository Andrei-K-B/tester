import { useMemo, useState, type FormEvent } from 'react'
import { expiryStatus } from '../lib/dates'
import { normalizeName } from '../lib/text'
import { useStore } from '../store/StoreContext'
import { DAYS, MEAL_TIMES, type Day, type MealTime } from '../types'
import ExpiryBadge from './ExpiryBadge'
import Modal from './Modal'

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
}

export default function PlanMealModal({ onClose }: { onClose: () => void }) {
  const { inventory, addMeal } = useStore()
  const [name, setName] = useState('')
  const [days, setDays] = useState<Day[]>([])
  const [times, setTimes] = useState<MealTime[]>([])
  const [picked, setPicked] = useState<string[]>([]) // pantry item names
  const [extras, setExtras] = useState<string[]>([]) // ingredients typed in by hand
  const [extraInput, setExtraInput] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const pantry = useMemo(() => [...inventory].sort((a, b) => a.name.localeCompare(b.name)), [inventory])

  function addExtra() {
    const value = extraInput.trim()
    if (!value) return
    const key = normalizeName(value)
    const exists = [...picked, ...extras].some((x) => normalizeName(x) === key)
    if (!exists) setExtras((list) => [...list, value])
    setExtraInput('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Give the meal a name.'
    if (days.length === 0) next.days = 'Pick at least one day.'
    if (times.length === 0) next.times = 'Pick at least one meal time.'
    const ingredients = [...picked, ...extras]
    if (ingredients.length === 0) next.ingredients = 'Pick or add at least one ingredient.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      await addMeal({
        name: name.trim(),
        days: DAYS.filter((d) => days.includes(d)),
        times: MEAL_TIMES.filter((t) => times.includes(t)),
        ingredients,
      })
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Plan a meal" onClose={onClose} wide>
      <form className="plan" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <div className="plan__form">
          <h2 className="modal__title">Plan a meal</h2>
          <div className="field">
            <label htmlFor="meal-name">Meal name</label>
            <input
              id="meal-name"
              value={name}
              autoFocus
              placeholder="Chilaquiles"
              aria-invalid={errors.name ? true : undefined}
              onChange={(e) => setName(e.target.value)}
            />
            {errors.name && (
              <p className="field__error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div className="plan__groups">
            <fieldset className="check-group">
              <legend>Day</legend>
              {DAYS.map((d) => (
                <label key={d} className="check">
                  <input type="checkbox" checked={days.includes(d)} onChange={() => setDays((l) => toggle(l, d))} />
                  {d}
                </label>
              ))}
              {errors.days && (
                <p className="field__error" role="alert">
                  {errors.days}
                </p>
              )}
            </fieldset>
            <fieldset className="check-group">
              <legend>Time</legend>
              {MEAL_TIMES.map((t) => (
                <label key={t} className="check">
                  <input type="checkbox" checked={times.includes(t)} onChange={() => setTimes((l) => toggle(l, t))} />
                  {t}
                </label>
              ))}
              {errors.times && (
                <p className="field__error" role="alert">
                  {errors.times}
                </p>
              )}
            </fieldset>
          </div>

          {errors.form && (
            <p className="form-error" role="alert">
              {errors.form}
            </p>
          )}
          <button type="submit" className="btn btn--primary btn--large" disabled={busy}>
            Add Meal
          </button>
        </div>

        <div className="plan__pantry">
          <h3>Ingredients</h3>
          <p className="field__hint">Anything you don’t have is added to the grocery list automatically.</p>
          {errors.ingredients && (
            <p className="field__error" role="alert">
              {errors.ingredients}
            </p>
          )}
          <ul className="pantry-list" aria-label="Pantry">
            {pantry.map((item) => (
              <li key={item.id}>
                <label className="pantry-item">
                  <ExpiryBadge status={expiryStatus(item.expiresAt)} />
                  <span className="pantry-item__name">{item.name}</span>
                  <input
                    type="checkbox"
                    checked={picked.includes(item.name)}
                    onChange={() => setPicked((l) => toggle(l, item.name))}
                  />
                </label>
              </li>
            ))}
            {pantry.length === 0 && <li className="field__hint">Your pantry is empty. Add ingredients below.</li>}
          </ul>

          <div className="extra">
            <label htmlFor="extra-ingredient">Need something else?</label>
            <div className="extra__row">
              <input
                id="extra-ingredient"
                value={extraInput}
                placeholder="Soy sauce"
                onChange={(e) => setExtraInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addExtra()
                  }
                }}
              />
              <button type="button" className="btn btn--small btn--ghost" onClick={addExtra}>
                Add
              </button>
            </div>
            {extras.length > 0 && (
              <ul className="chips">
                {extras.map((x) => (
                  <li key={x} className="chip">
                    {x}
                    <button
                      type="button"
                      aria-label={`Remove ${x}`}
                      onClick={() => setExtras((l) => l.filter((y) => y !== x))}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </form>
    </Modal>
  )
}
