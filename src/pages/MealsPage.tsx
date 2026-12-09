import { useState } from 'react'
import ConfirmModal from '../components/ConfirmModal'
import { TrashIcon } from '../components/Icons'
import PlanMealModal from '../components/PlanMealModal'
import { useStore } from '../store/StoreContext'
import { DAYS, MEAL_TIMES, type Meal } from '../types'

// Monday-first index of today, to highlight the current day.
const TODAY = DAYS[(new Date().getDay() + 6) % 7]

const earliestTime = (m: Meal) => Math.min(...m.times.map((t) => MEAL_TIMES.indexOf(t)))

export default function MealsPage() {
  const { meals, memberName, deleteMeal } = useStore()
  const [planning, setPlanning] = useState(false)
  const [deleting, setDeleting] = useState<Meal | null>(null)

  return (
    <>
      <h1 className="sr-only">Meals</h1>
      <button type="button" className="plan-bar" onClick={() => setPlanning(true)}>
        Plan a Meal
      </button>

      <div className="week">
        {DAYS.map((day) => {
          const dayMeals = meals.filter((m) => m.days.includes(day)).sort((a, b) => earliestTime(a) - earliestTime(b))
          return (
            <section key={day} className="day" aria-label={day}>
              <h2 className={`day__title${day === TODAY ? ' day__title--today' : ''}`}>
                {day}
                {day === TODAY && <span className="sr-only"> (today)</span>}
              </h2>
              <div className="card day__card">
                {dayMeals.length === 0 ? (
                  <p className="day__empty">No Meals Planned {day === TODAY ? 'for today' : 'this day'}</p>
                ) : (
                  dayMeals.map((m) => (
                    <article key={m.id} className="meal">
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger meal__delete"
                        aria-label={`Delete ${m.name}`}
                        onClick={() => setDeleting(m)}
                      >
                        <TrashIcon size={16} />
                      </button>
                      <h3>
                        {m.times.join(' / ')}: <strong>{m.name}</strong>
                      </h3>
                      <p>Created By: {memberName(m.createdById)}</p>
                      <p className="meal__ingredients-label">Ingredients:</p>
                      <p>{m.ingredients.join(', ')}</p>
                    </article>
                  ))
                )}
              </div>
            </section>
          )
        })}
      </div>

      {planning && <PlanMealModal onClose={() => setPlanning(false)} />}
      {deleting && (
        <ConfirmModal
          title={`Delete ${deleting.name}?`}
          message={
            deleting.days.length > 1
              ? 'This removes the meal from every day it’s planned. Groceries already added stay on the list.'
              : 'Groceries already added for this meal stay on the list.'
          }
          confirmLabel="Delete meal"
          onConfirm={() => deleteMeal(deleting.id)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}
