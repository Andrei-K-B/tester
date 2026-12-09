// ─────────────────────────────────────────────────────────────────────────────
// Data-access layer for Fridgr.ai.
//
// Every function here is what the React app calls to read/write data. Right now
// they run against an in-memory mock (mockDb.ts) and reset on page refresh.
//
// TODO(backend): replace each function body with a fetch() to the Express/MongoDB
// API. Keep the signatures and return types the same and nothing else in the
// app needs to change. Suggested endpoints:
//
//   login            POST   /api/auth/login               { email, password }
//   signup           POST   /api/auth/signup              { email, password }
//   logout           POST   /api/auth/logout
//   createHousehold  POST   /api/households               { name }
//   joinHousehold    POST   /api/households/join          { code }
//   getSnapshot      GET    /api/households/:id/...       members, inventory, meals, grocery, purchases
//                           (use Promise.all over several endpoints, or one combined endpoint)
//   addInventoryItem POST   /api/inventory                (also logs a purchase when price > 0)
//   updateInventory… PUT    /api/inventory/:id
//   deleteInventory… DELETE /api/inventory/:id
//   addMeal          POST   /api/meals                    (+ grocery auto-add, see below)
//   deleteMeal       DELETE /api/meals/:id
//   addGroceryItem   POST   /api/grocery
//   deleteGrocery…   DELETE /api/grocery/:id
//   markGroceryBought POST  /api/grocery/:id/bought       { price, buyerId, expiresAt }
//
// Real auth should return a session cookie/JWT and hash passwords server-side.
// The mock accepts any email/password.
// ─────────────────────────────────────────────────────────────────────────────

import { uid } from '../lib/ids'
import { normalizeName, titleCase } from '../lib/text'
import {
  FRIDGR_ID,
  type BoughtDetails,
  type CurrentUser,
  type GroceryItem,
  type InventoryItem,
  type Meal,
  type NewInventoryItem,
  type NewMeal,
  type Session,
  type Snapshot,
} from '../types'
import { DEMO_INVITE_CODE, MEMBER_COLORS, db, loadDemoData, resetDb } from './mockDb'

function requireUser(): CurrentUser {
  if (!db.user) throw new Error('You need to log in first.')
  return db.user
}

function nameFromEmail(email: string): string {
  const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim()
  return titleCase(local) || 'Roommate'
}

function registerMember(user: CurrentUser): void {
  if (!db.members.some((m) => m.id === user.id)) {
    db.members.push({ id: user.id, name: user.name, color: MEMBER_COLORS[db.members.length % MEMBER_COLORS.length] })
  }
}

function inviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

const snapshot = (): Snapshot =>
  structuredClone({
    household: db.household,
    members: db.members,
    inventory: db.inventory,
    meals: db.meals,
    grocery: db.grocery,
    purchases: db.purchases,
  })

export const api = {
  // ── Auth ───────────────────────────────────────────────────────────────────
  // TODO(backend): POST /api/auth/login
  async login(email: string, password: string): Promise<Session> {
    if (!email.trim() || !password) throw new Error('Enter your email and password.')
    // Mock: any credentials work and land in the sample household. "tyler@…" signs in as Tyler.
    loadDemoData()
    const name = nameFromEmail(email)
    const existing = db.members.find((m) => m.name.toLowerCase() === name.toLowerCase())
    const user: CurrentUser = { id: existing?.id ?? uid('u'), email: email.trim(), name: existing?.name ?? name }
    db.user = user
    registerMember(user)
    return { user, household: db.household }
  },

  // TODO(backend): POST /api/auth/signup
  async signup(email: string, password: string): Promise<Session> {
    if (!email.trim() || !password) throw new Error('Enter your email and password.')
    resetDb()
    const user: CurrentUser = { id: uid('u'), email: email.trim(), name: nameFromEmail(email) }
    db.user = user
    return { user, household: null }
  },

  // TODO(backend): POST /api/auth/logout
  async logout(): Promise<void> {
    resetDb()
  },

  // ── Households ─────────────────────────────────────────────────────────────
  // TODO(backend): POST /api/households
  async createHousehold(name: string): Promise<void> {
    const user = requireUser()
    Object.assign(db, { inventory: [], meals: [], grocery: [], purchases: [], members: [] })
    db.household = { id: uid('h'), name: name.trim(), inviteCode: inviteCode() }
    registerMember(user)
  },

  // TODO(backend): POST /api/households/join
  async joinHousehold(code: string): Promise<void> {
    const user = requireUser()
    if (code.trim().toUpperCase() !== DEMO_INVITE_CODE) {
      throw new Error('We couldn’t find a household with that invite code. Check it and try again.')
    }
    loadDemoData()
    registerMember(user)
  },

  // ── Read everything for the current household ─────────────────────────────
  // TODO(backend): GET members / inventory / meals / grocery / purchases for db.household
  async getSnapshot(): Promise<Snapshot> {
    return snapshot()
  },

  // ── Inventory ──────────────────────────────────────────────────────────────
  // TODO(backend): POST /api/inventory. The server should also create the Purchase when price > 0.
  async addInventoryItem(input: NewInventoryItem): Promise<InventoryItem> {
    const user = requireUser()
    const item: InventoryItem = {
      id: uid('inv'),
      name: input.name,
      quantity: input.quantity,
      boughtAt: new Date().toISOString(),
      expiresAt: input.expiresAt,
      ownerId: user.id,
    }
    db.inventory.push(item)
    if (input.price && input.price > 0) {
      db.purchases.push({ id: uid('pur'), itemName: input.name, price: input.price, buyerId: user.id, date: item.boughtAt })
    }
    return item
  },

  // TODO(backend): PUT /api/inventory/:id
  async updateInventoryItem(
    id: string,
    patch: Partial<Pick<InventoryItem, 'name' | 'quantity' | 'expiresAt'>>,
  ): Promise<void> {
    const item = db.inventory.find((i) => i.id === id)
    if (!item) throw new Error('That item no longer exists.')
    Object.assign(item, patch)
  },

  // TODO(backend): DELETE /api/inventory/:id
  async deleteInventoryItem(id: string): Promise<void> {
    db.inventory = db.inventory.filter((i) => i.id !== id)
  },

  // ── Meals ──────────────────────────────────────────────────────────────────
  // TODO(backend): POST /api/meals.
  // The grocery auto-add below can live on the server (preferred, one request) or stay on the
  // client by calling POST /api/grocery for each missing ingredient.
  async addMeal(input: NewMeal): Promise<{ meal: Meal; addedToGrocery: GroceryItem[] }> {
    const user = requireUser()
    const meal: Meal = { id: uid('meal'), ...input, createdById: user.id }
    db.meals.push(meal)

    const addedToGrocery: GroceryItem[] = []
    for (const ingredient of meal.ingredients) {
      const key = normalizeName(ingredient)
      const haveIt = db.inventory.some((i) => normalizeName(i.name) === key)
      const alreadyListed = db.grocery.some((g) => normalizeName(g.name) === key)
      if (!haveIt && !alreadyListed) {
        const item: GroceryItem = { id: uid('gro'), name: ingredient, quantity: '1', addedBy: FRIDGR_ID }
        db.grocery.push(item)
        addedToGrocery.push(item)
      }
    }
    return { meal, addedToGrocery }
  },

  // TODO(backend): DELETE /api/meals/:id
  async deleteMeal(id: string): Promise<void> {
    db.meals = db.meals.filter((m) => m.id !== id)
  },

  // ── Grocery ────────────────────────────────────────────────────────────────
  // TODO(backend): POST /api/grocery
  async addGroceryItem(name: string, quantity: string): Promise<void> {
    const user = requireUser()
    db.grocery.push({ id: uid('gro'), name, quantity, addedBy: user.id })
  },

  // TODO(backend): DELETE /api/grocery/:id
  async deleteGroceryItem(id: string): Promise<void> {
    db.grocery = db.grocery.filter((g) => g.id !== id)
  },

  // TODO(backend): POST /api/grocery/:id/bought. The server should move the item into inventory and log the purchase atomically.
  async markGroceryBought(id: string, details: BoughtDetails): Promise<InventoryItem> {
    const grocery = db.grocery.find((g) => g.id === id)
    if (!grocery) throw new Error('That item is no longer on the grocery list.')
    db.grocery = db.grocery.filter((g) => g.id !== id)
    const item: InventoryItem = {
      id: uid('inv'),
      name: grocery.name,
      quantity: grocery.quantity,
      boughtAt: new Date().toISOString(),
      expiresAt: details.expiresAt,
      ownerId: details.buyerId,
    }
    db.inventory.push(item)
    if (details.price && details.price > 0) {
      db.purchases.push({
        id: uid('pur'),
        itemName: grocery.name,
        price: details.price,
        buyerId: details.buyerId,
        date: item.boughtAt,
      })
    }
    return item
  },
}
