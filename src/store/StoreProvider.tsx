import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, EMPTY_SNAPSHOT } from '../api/client'
import { formatDayList } from '../lib/dates'
import { formatMoney } from '../lib/text'
import { FRIDGR_ID, type CurrentUser, type Snapshot } from '../types'
import { StoreContext, type StoreValue, type Toast, type ToastKind } from './StoreContext'

/** How often an open, visible tab re-fetches so roommates' changes show up without a reload. */
const LIVE_REFRESH_MS = 20_000
let toastCounter = 0

/**
 * Holds the app's state in React and calls src/api/client.ts for every change.
 * After each write we re-fetch the snapshot so the UI always shows what the server has, and while the
 * tab is visible we also re-fetch every LIVE_REFRESH_MS and whenever it regains focus.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [data, setData] = useState<Snapshot>(EMPTY_SNAPSHOT)
  const [notice, setNotice] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  // True until we know whether a stored token still signs the user in, so the login page doesn't flash.
  const [restoring, setRestoring] = useState(api.hasStoredSession())
  // Each snapshot fetch takes a number; a slow, older response never overwrites a newer one.
  const fetchSeq = useRef(0)

  const dismissToast = (id: number) => setToasts((t) => t.filter((x) => x.id !== id))
  const showToast = (message: string, kind: ToastKind = 'success') => {
    const id = ++toastCounter
    setToasts((t) => [...t, { id, message, kind }])
    window.setTimeout(() => dismissToast(id), 4500)
  }
  const refresh = async (): Promise<Snapshot> => {
    const mine = ++fetchSeq.current
    const next = await api.getSnapshot()
    if (mine === fetchSeq.current) setData(next)
    return next
  }

  const clearSession = () => {
    fetchSeq.current++ // drop any fetch still in flight
    setUser(null)
    setData(EMPTY_SNAPSHOT)
    setNotice(null)
  }

  useEffect(() => {
    let cancelled = false
    // Any 401 on an authenticated request means the token expired or was revoked: back to the login page.
    api.setUnauthorizedHandler(() => {
      clearSession()
      showToast('Your session has ended. Please log in again.', 'info')
    })

    if (!api.hasStoredSession()) return
    void (async () => {
      try {
        const session = await api.restoreSession()
        if (cancelled || !session) return
        const snapshot = await api.getSnapshot()
        if (cancelled) return
        setUser(session.user)
        setData(snapshot)
      } catch (err) {
        if (cancelled) return
        // Offline or server down: keep the token so a reload can retry, and say what happened.
        showToast(err instanceof ApiError ? err.message : 'Could not restore your session.', 'error')
      } finally {
        if (!cancelled) setRestoring(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // Runs once on mount: the callbacks above only call state setters, so they never go stale.
  }, [])

  // Live refresh while signed in to a household.
  const userId = user?.id
  const householdId = data.household?.id
  useEffect(() => {
    if (!userId || !householdId) return
    let busy = false
    const tick = async () => {
      if (busy || document.visibilityState !== 'visible') return
      busy = true
      try {
        const next = await refresh()
        if (!next.household) showToast('You’re no longer a member of this household.', 'info')
      } catch {
        /* offline or server hiccup: try again on the next tick (a 401 is handled by the client) */
      } finally {
        busy = false
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick()
    }
    const timer = window.setInterval(() => void tick(), LIVE_REFRESH_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
    // refresh/showToast only use refs and state setters, so the latest render's copies aren't needed.
  }, [userId, householdId])

  const memberName = (id: string) =>
    id === FRIDGR_ID ? 'Fridgr.ai' : (data.members.find((m) => m.id === id)?.name ?? 'Former member')

  const value: StoreValue = {
    currentUser: user,
    restoring,
    household: data.household,
    members: data.members,
    inventory: data.inventory,
    meals: data.meals,
    grocery: data.grocery,
    purchases: data.purchases,
    settlements: data.settlements,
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
      clearSession()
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
    leaveHousehold: async () => {
      const name = data.household?.name ?? 'the household'
      await api.leaveHousehold()
      fetchSeq.current++
      setData(EMPTY_SNAPSHOT)
      setNotice(null)
      showToast(`You left ${name}.`, 'info')
    },
    removeMember: async (memberId) => {
      const name = memberName(memberId)
      await api.removeMember(memberId)
      await refresh()
      showToast(`Removed ${name} from the household.`, 'info')
    },
    newInviteCode: async () => {
      const household = await api.newInviteCode()
      await refresh()
      showToast(`New invite code: ${household.inviteCode}. The old one no longer works.`)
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
        setNotice(`Added ${n} item${n === 1 ? '' : 's'} from “${meal.name}” (${formatDayList(meal.dates)}) to the grocery list`)
        showToast(`“${meal.name}” planned. ${n} missing item${n === 1 ? '' : 's'} added to the grocery list.`)
      } else {
        showToast(`“${meal.name}” planned. You already have everything.`)
      }
    },
    deleteMeal: async (id, date) => {
      const name = data.meals.find((m) => m.id === id)?.name ?? 'Meal'
      await api.deleteMeal(id, date)
      await refresh()
      showToast(`Removed “${name}” from the plan.`, 'info')
    },
    markMealCooked: async (id, date, items) => {
      const meal = await api.markMealCooked(id, date, items)
      await refresh()
      const used = items.filter((i) => i.quantity === null).length
      showToast(
        used > 0
          ? `Enjoy “${meal.name}”! ${used} used-up item${used === 1 ? '' : 's'} removed from inventory.`
          : `Enjoy “${meal.name}”! Inventory updated.`,
      )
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

    addSettlement: async (fromId, toId, amount) => {
      await api.addSettlement(fromId, toId, amount)
      await refresh()
      showToast(`Recorded ${memberName(fromId)} paying ${memberName(toId)} ${formatMoney(amount)}.`)
    },
    deleteSettlement: async (id) => {
      await api.deleteSettlement(id)
      await refresh()
      showToast('Payment undone.', 'info')
    },

    showToast,
    dismissToast,
    memberName,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
