import { createContext, useContext } from 'react'
import type {
  BoughtDetails,
  CurrentUser,
  GroceryItem,
  Household,
  InventoryItem,
  Meal,
  Member,
  NewInventoryItem,
  NewMeal,
  Purchase,
} from '../types'

export type ToastKind = 'success' | 'error' | 'info'
export interface Toast {
  id: number
  message: string
  kind: ToastKind
}

export interface StoreValue {
  // state
  currentUser: CurrentUser | null
  /** True while a saved login is being checked on page load. */
  restoring: boolean
  household: Household | null
  members: Member[]
  inventory: InventoryItem[]
  meals: Meal[]
  grocery: GroceryItem[]
  purchases: Purchase[]
  groceryNotice: string | null
  toasts: Toast[]

  // auth + household
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  createHousehold: (name: string) => Promise<void>
  joinHousehold: (code: string) => Promise<void>

  // inventory
  addInventoryItem: (input: NewInventoryItem) => Promise<void>
  updateInventoryItem: (
    id: string,
    patch: Partial<Pick<InventoryItem, 'name' | 'quantity' | 'expiresAt'>>,
  ) => Promise<void>
  deleteInventoryItem: (id: string) => Promise<void>

  // meals
  addMeal: (input: NewMeal) => Promise<void>
  deleteMeal: (id: string) => Promise<void>

  // grocery
  addGroceryItem: (name: string, quantity: string) => Promise<void>
  deleteGroceryItem: (id: string) => Promise<void>
  markGroceryBought: (id: string, details: BoughtDetails) => Promise<void>
  dismissGroceryNotice: () => void

  // ui helpers
  showToast: (message: string, kind?: ToastKind) => void
  dismissToast: (id: number) => void
  /** Display name for a member id ("Fridgr.ai" for auto-added grocery items). */
  memberName: (id: string) => string
}

export const StoreContext = createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useStore must be used inside <StoreProvider>')
  return value
}
