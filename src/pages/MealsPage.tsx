import { useState } from 'react'
import ConfirmModal from '../components/ConfirmModal'
import CookedModal from '../components/CookedModal'
import { CheckIcon, TrashIcon } from '../components/Icons'
import PlanMealModal from '../components/PlanMealModal'
import { addDays, formatMonthDay, formatShortDate, startOfWeek, todayDateOnly, weekDays } from '../lib/dates'
import { useStore } from '../store/StoreContext'
import { DAYS, MEAL_TIMES, type Meal } from '../types'

const earliestTime = (m: Meal) => Math.min(...m.times.map((t) => MEAL_TIMES.indexOf(t)))

interface Occurrence {
  meal: Meal
  date: string
}

export default function MealsPage() {
  const { meals, memberName, deleteMeal } = useStore()
  const today = todayDateOnly()
  const thisWeek = startOfWeek(today)
  const [weekStart, setWeekStart] = useState(thisWeek)
  const [planning, setPlanning] = useState(false)
  const [deleting, setDeleting] = useState<Occurrence | null>(null)
  const [cooking, setCooking] = useState<Occurrence | null>(null)
  const dates = weekDays(weekStart)

  return (
    <>
      <h1 className="sr-only">Meals</h1>
      <button type="button" className="plan-bar" onClick={() => setPlanning(true)}>
        Plan a Meal
      </button>

      <nav className="week-nav" aria-label="Choose week">
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          ‹ Previous
        </button>
        <p className="week-nav__label" aria-live="polite">
          {formatMonthDay(dates[0])} – {formatMonthDay(dates[6])}
          {weekStart === thisWeek && <span className="week-nav__tag">This week</span>}
        </p>
        {weekStart !== thisWeek && (
          <button type="button" className="btn btn--small btn--ghost" onClick={() => setWeekStart(thisWeek)}>
            Today
          </button>
        )}
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          Next ›
        </button>
      </nav>

      <div className="week">
        {dates.map((date, i) => {
          const day = DAYS[i]
          const isToday = date === today
          const dayMeals = meals
            .filter((m) => m.dates.includes(date))
            .sort((a, b) => earliestTime(a) - earliestTime(b))
          return (
            <section key={date} className="day" aria-label={formatShortDate(date)}>
              <h2 className={`day__title${isToday ? ' day__title--today' : ''}`}>
                {day} <span className="day__date">{formatMonthDay(date)}</span>
                {isToday && <span className="sr-only"> (today)</span>}
              </h2>
              <div className="card day__card">
                {dayMeals.length === 0 ? (
                  <p className="day__empty">No Meals Planned {isToday ? 'for today' : 'this day'}</p>
                ) : (
                  dayMeals.map((m) => {
                    const cooked = m.cooked.includes(date)
                    return (
                      <article key={m.id} className={`meal${cooked ? ' meal--cooked' : ''}`}>
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger meal__delete"
                          aria-label={`Delete ${m.name} on ${formatShortDate(date)}`}
                          onClick={() => setDeleting({ meal: m, date })}
                        >
                          <TrashIcon size={16} />
                        </button>
                        <h3>
                          {m.times.join(' / ')}: <strong>{m.name}</strong>
                        </h3>
                        <p>Created By: {memberName(m.createdById)}</p>
                        <p className="meal__ingredients-label">Ingredients:</p>
                        <p>{m.ingredients.join(', ')}</p>
                        {cooked ? (
                          <p className="meal__cooked">
                            <CheckIcon size={14} /> Cooked
                          </p>
                        ) : (
                          date <= today && (
                            <button
                              type="button"
                              className="btn btn--small btn--primary meal__cook"
                              onClick={() => setCooking({ meal: m, date })}
                            >
                              Cooked it
                            </button>
                          )
                        )}
                      </article>
                    )
                  })
                )}
              </div>
            </section>
          )
        })}
      </div>

      {planning && <PlanMealModal weekStart={weekStart} onClose={() => setPlanning(false)} />}
      {cooking && <CookedModal meal={cooking.meal} date={cooking.date} onClose={() => setCooking(null)} />}
      {deleting && (
        <ConfirmModal
          title={`Delete ${deleting.meal.name}?`}
          message={
            deleting.meal.dates.length > 1
              ? `This removes it from ${formatShortDate(deleting.date)} only. It stays planned on ${
                  deleting.meal.dates.length - 1
                } other day${deleting.meal.dates.length === 2 ? '' : 's'}. Groceries already added stay on the list.`
              : 'Groceries already added for this meal stay on the list.'
          }
          confirmLabel="Delete meal"
          onConfirm={() => deleteMeal(deleting.meal.id, deleting.date)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}
