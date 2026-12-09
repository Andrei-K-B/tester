// Shared types for Fridgr.ai. These mirror the documents the API in /server returns
// (ids are ObjectId strings, timestamps are ISO strings, calendar days are yyyy-mm-dd).

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export type Day = (typeof DAYS)[number]

export const MEAL_TIMES = ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Other'] as const
export type MealTime = (typeof MEAL_TIMES)[number]

/** Used as `addedBy` for grocery items that were generated from a planned meal. */
export const FRIDGR_ID = 'fridgr'

export interface CurrentUser {
  id: string
  email: string
  name: string
}

export interface Member {
  id: string
  name: string
  /** Pastel colour used for the member's pill and pie-chart slice. */
  color: string
}

export interface Household {
  id: string
  name: string
  inviteCode: string
  /** Member who can remove others and issue a new invite code. */
  ownerId: string
}

export interface InventoryItem {
  id: string
  name: string
  /** Free text such as "6 breasts" or "2 heads". */
  quantity: string
  /** ISO timestamp. */
  boughtAt: string
  /** yyyy-mm-dd, or null when the item doesn't expire / is unknown. */
  expiresAt: string | null
  ownerId: string
}

export interface Meal {
  id: string
  name: string
  /** Calendar days (yyyy-mm-dd) the meal is planned for, sorted. */
  dates: string[]
  times: MealTime[]
  /** Ingredient names. Ones missing from inventory get added to the grocery list. */
  ingredients: string[]
  createdById: string
  /** Days from `dates` that someone marked as cooked. */
  cooked: string[]
}

export interface GroceryItem {
  id: string
  name: string
  quantity: string
  /** Member id, or FRIDGR_ID when auto-added from a meal. */
  addedBy: string
}

export interface Purchase {
  id: string
  itemName: string
  price: number
  buyerId: string
  /** ISO timestamp. */
  date: string
  /** Member ids sharing the cost equally. Just [buyerId] for a personal purchase. */
  splitAmong: string[]
}

/** A payment from one roommate to another that pays down what they owe. */
export interface Settlement {
  id: string
  fromId: string
  toId: string
  amount: number
  /** ISO timestamp. */
  date: string
  createdById: string
}

export interface Snapshot {
  household: Household | null
  members: Member[]
  inventory: InventoryItem[]
  meals: Meal[]
  grocery: GroceryItem[]
  purchases: Purchase[]
  settlements: Settlement[]
}

export interface Session {
  user: CurrentUser
  household: Household | null
}

export interface NewInventoryItem {
  name: string
  quantity: string
  expiresAt: string | null
  /** When set (> 0), a purchase is logged for the current user. */
  price: number | null
  /** Don't split the price with roommates. */
  personal: boolean
}

export interface NewMeal {
  name: string
  dates: string[]
  times: MealTime[]
  ingredients: string[]
}

export interface BoughtDetails {
  price: number | null
  buyerId: string
  expiresAt: string | null
  /** Don't split the price with roommates. */
  personal: boolean
}

/** What happened to an inventory item when a meal was cooked: null quantity means used up. */
export interface CookedChange {
  id: string
  quantity: string | null
}
