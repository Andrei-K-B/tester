import type { ComponentType } from 'react'
import Navbar from './components/Navbar'
import Toasts from './components/Toasts'
import { useHashRoute, type Route } from './lib/useHashRoute'
import AuthPage from './pages/AuthPage'
import ExpensesPage from './pages/ExpensesPage'
import GroceryPage from './pages/GroceryPage'
import HouseholdSetupPage from './pages/HouseholdSetupPage'
import InventoryPage from './pages/InventoryPage'
import MealsPage from './pages/MealsPage'
import { useStore } from './store/StoreContext'

const PAGES: Record<Route, ComponentType> = {
  inventory: InventoryPage,
  meals: MealsPage,
  grocery: GroceryPage,
  expenses: ExpensesPage,
}

export default function App() {
  const { currentUser, household, restoring } = useStore()
  const route = useHashRoute()
  const Page = PAGES[route]

  let content
  if (restoring) {
    content = (
      <div className="auth-bg" role="status" aria-live="polite">
        <p className="auth-card__hint">Loading your household…</p>
      </div>
    )
  } else if (!currentUser) {
    content = <AuthPage />
  } else if (!household) {
    content = <HouseholdSetupPage />
  } else {
    content = (
      <>
        <Navbar route={route} />
        <main className="page" key={route}>
          <Page />
        </main>
      </>
    )
  }

  return (
    <>
      {content}
      <Toasts />
    </>
  )
}
