// Data-access layer for Fridgr.ai: every read/write the React app does goes through here
// and talks to the Express + MongoDB API in /server.
//
// Auth: the API returns a signed token on signup/login. We keep it in localStorage and send it as
// `Authorization: Bearer <token>`. A 401 anywhere clears the token and signs the user out.

import {
  type BoughtDetails,
  type CookedChange,
  type GroceryItem,
  type Household,
  type InventoryItem,
  type Meal,
  type NewInventoryItem,
  type NewMeal,
  type Session,
  type Settlement,
  type Snapshot,
} from '../types'

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api').replace(/\/$/, '')
const TOKEN_KEY = 'fridgr.token'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const EMPTY_SNAPSHOT: Snapshot = {
  household: null,
  members: [],
  inventory: [],
  meals: [],
  grocery: [],
  purchases: [],
  settlements: [],
}

let token: string | null = readToken()
let onUnauthorized: () => void = () => {}

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function setToken(next: string | null): void {
  token = next
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable (private mode): session simply won't survive a refresh */
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Can’t reach the server. Check your connection and try again.')
  }

  if (res.status === 204) return undefined as T
  const json = (await res.json().catch(() => null)) as { message?: string; data?: T } | null
  if (!res.ok) {
    // An expired/invalid token on an authenticated call means the session is over. (Login itself also 401s on bad credentials.)
    if (res.status === 401 && token) {
      setToken(null)
      onUnauthorized()
    }
    throw new ApiError(res.status, json?.message ?? 'Something went wrong. Please try again.')
  }
  return json?.data as T
}

interface AuthResult extends Session {
  token: string
}

export const api = {
  /** Called by the store so a 401 from any request returns the user to the login screen. */
  setUnauthorizedHandler(fn: () => void): void {
    onUnauthorized = fn
  },

  /** Whether a login token was saved by an earlier visit (it may since have expired). */
  hasStoredSession(): boolean {
    return token !== null
  },

  // ── Auth ───────────────────────────────────────────────────────────────────
  async login(email: string, password: string): Promise<Session> {
    const { token: t, ...session } = await request<AuthResult>('POST', '/auth/login', { email, password })
    setToken(t)
    return session
  },

  async signup(email: string, password: string): Promise<Session> {
    const { token: t, ...session } = await request<AuthResult>('POST', '/auth/signup', { email, password })
    setToken(t)
    return session
  },

  /** Restores a session from a stored token on page load. Resolves null when logged out/expired. */
  async restoreSession(): Promise<Session | null> {
    if (!token) return null
    try {
      return await request<Session>('GET', '/auth/me')
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) throw err // offline: keep the token, let the UI show an error
      setToken(null)
      return null
    }
  },

  async logout(): Promise<void> {
    try {
      await request<void>('POST', '/auth/logout')
    } catch {
      /* logging out locally is what matters */
    }
    setToken(null)
  },

  // ── Households ─────────────────────────────────────────────────────────────
  async createHousehold(name: string): Promise<void> {
    await request('POST', '/household', { name })
  },

  async joinHousehold(code: string): Promise<void> {
    await request('POST', '/household/join', { code })
  },

  // The last member to leave deletes the household and everything in it.
  leaveHousehold: () => request<void>('POST', '/household/leave'),

  // Owner only.
  removeMember: (memberId: string) => request<void>('POST', `/household/members/${memberId}/remove`),
  newInviteCode: () => request<Household>('POST', '/household/invite-code'),

  // ── Read everything for the current household ─────────────────────────────
  async getSnapshot(): Promise<Snapshot> {
    try {
      return await request<Snapshot>('GET', '/household/snapshot')
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) return EMPTY_SNAPSHOT // logged in, no household (yet, or any more)
      throw err
    }
  },

  // ── Inventory ──────────────────────────────────────────────────────────────
  // The server also logs a Purchase for the current user when price > 0.
  addInventoryItem: (input: NewInventoryItem) => request<InventoryItem>('POST', '/inventory', input),

  async updateInventoryItem(
    id: string,
    patch: Partial<Pick<InventoryItem, 'name' | 'quantity' | 'expiresAt'>>,
  ): Promise<void> {
    await request('PUT', `/inventory/${id}`, patch)
  },

  deleteInventoryItem: (id: string) => request<void>('DELETE', `/inventory/${id}`),

  // ── Meals ──────────────────────────────────────────────────────────────────
  // The server adds any ingredient that isn't in inventory or already on the grocery list.
  addMeal: (input: NewMeal) => request<{ meal: Meal; addedToGrocery: GroceryItem[] }>('POST', '/meals', input),

  /** With a date, removes only that day (the whole meal if it was its last day). */
  deleteMeal: (id: string, date?: string) =>
    request<void>('DELETE', `/meals/${id}${date ? `?date=${encodeURIComponent(date)}` : ''}`),

  // Marks one day of the meal as cooked and updates the inventory items it used.
  markMealCooked: (id: string, date: string, items: CookedChange[]) =>
    request<Meal>('POST', `/meals/${id}/cooked`, { date, items }),

  // ── Grocery ────────────────────────────────────────────────────────────────
  async addGroceryItem(name: string, quantity: string): Promise<void> {
    await request('POST', '/grocery', { name, quantity })
  },

  deleteGroceryItem: (id: string) => request<void>('DELETE', `/grocery/${id}`),

  // Moves the item into inventory and logs the purchase atomically on the server.
  markGroceryBought: (id: string, details: BoughtDetails) =>
    request<InventoryItem>('POST', `/grocery/${id}/bought`, details),

  // ── Settle up ──────────────────────────────────────────────────────────────
  // Only the payer or the person paid can record or undo a payment.
  addSettlement: (fromId: string, toId: string, amount: number) =>
    request<Settlement>('POST', '/settlements', { fromId, toId, amount }),

  deleteSettlement: (id: string) => request<void>('DELETE', `/settlements/${id}`),
}
