import { useState, type ReactNode } from 'react'
import { api } from '../api/client'
import { SHORT_DAY } from '../lib/text'
import { FRIDGR_ID, type CurrentUser, type Snapshot } from '../types'
import { StoreContext, type StoreValue, type Toast, type ToastKind } from './StoreContext'

const EMPTY: Snapshot = { household: null, members: [], inventory: [], meals: [], grocery: [], purchases: [] }
let toastCounter = 0

/**
 * Holds the app's state in React and calls src/api/client.ts for every change.
 * After each write we re-fetch the snapshot so the UI always shows what the "server" has.
 * TODO(backend): if refetching everything feels slow, update state from each response instead.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [data, setData] = useState<Snapshot>(EMPTY)
  const [notice, setNotice] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismissToast = (id: number) => setToasts((t) => t.filter((x) => x.id !== id))
  const showToast = (message: string, kind: ToastKind = 'success') => {
    const id = ++toastCounter
    setToasts((t) => [...t, { id, message, kind }])
    window.setTimeout(() => dismissToast(id), 4500)
  }
  const refresh = async () => setData(await api.getSnapshot())

  const memberName = (id: string) =>
    id === FRIDGR_ID ? 'Fridgr.ai' : (data.members.find((m) => m.id === id)?.name ?? 'Former member')

  const value: StoreValue = {
    currentUser: user,
    household: data.household,
    members: data.members,
    inventory: data.inventory,
    meals: data.meals,
    grocery: data.grocery,
    purchases: data.purchases,
    groceryNotice: notice,
    toasts,

    login: async (email, password) => {
      const session = await api.login(email, password)
      setUser(session.user)
      setNotice(null)
      await refresh()
    },
    signup: async (email, password) => {
      const session = await api.signup(email, password)
      setUser(session.user)
      setNotice(null)
      await refresh()
    },
    logout: async () => {
      await api.logout()
      setUser(null)
      setData(EMPTY)
      setNotice(null)
      setToasts([])
    },
    createHousehold: async (name) => {
      await api.createHousehold(name)
      await refresh()
      showToast(`Household “${name}” created. Share the invite code from the account menu.`)
    },
    joinHousehold: async (code) => {
      await api.joinHousehold(code)
      await refresh()
      showToast('You joined the household.')
    },

    addInventoryItem: async (input) => {
      await api.addInventoryItem(input)
      await refresh()
      showToast(`Added ${input.name} to inventory.`)
    },
    updateInventoryItem: async (id, patch) => {
      await api.updateInventoryItem(id, patch)
      await refresh()
      showToast('Item updated.')
    },
    deleteInventoryItem: async (id) => {
      const name = data.inventory.find((i) => i.id === id)?.name ?? 'Item'
      await api.deleteInventoryItem(id)
      await refresh()
      showToast(`Removed ${name} from inventory.`, 'info')
    },

    addMeal: async (input) => {
      const { meal, addedToGrocery } = await api.addMeal(input)
      await refresh()
      if (addedToGrocery.length > 0) {
        const n = addedToGrocery.length
        const when = meal.days.map((d) => SHORT_DAY[d]).join(', ')
        setNotice(`Added ${n} item${n === 1 ? '' : 's'} from “${meal.name}” (${when}) to the grocery list`)
        showToast(`“${meal.name}” planned. ${n} missing item${n === 1 ? '' : 's'} added to the grocery list.`)
      } else {
        showToast(`“${meal.name}” planned. You already have everything.`)
      }
    },
    deleteMeal: async (id) => {
      const name = data.meals.find((m) => m.id === id)?.name ?? 'Meal'
      await api.deleteMeal(id)
      await refresh()
      showToast(`Removed “${name}” from the plan.`, 'info')
    },

    addGroceryItem: async (name, quantity) => {
      await api.addGroceryItem(name, quantity)
      await refresh()
      showToast(`Added ${name} to the grocery list.`)
    },
    deleteGroceryItem: async (id) => {
      const name = data.grocery.find((g) => g.id === id)?.name ?? 'Item'
      await api.deleteGroceryItem(id)
      await refresh()
      showToast(`Removed ${name} from the grocery list.`, 'info')
    },
    markGroceryBought: async (id, details) => {
      const item = await api.markGroceryBought(id, details)
      await refresh()
      showToast(`${item.name} is now in your inventory.`)
    },
    dismissGroceryNotice: () => setNotice(null),

    showToast,
    dismissToast,
    memberName,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
