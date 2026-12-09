// In-memory "database" used until the real MongoDB backend exists.
// TODO(backend): delete this file once src/api/client.ts talks to the real API.

import { dateOnlyInDays, isoDaysAgo, isoDaysAgoThisMonth } from '../lib/dates'
import { uid } from '../lib/ids'
import {
  FRIDGR_ID,
  type CurrentUser,
  type GroceryItem,
  type Household,
  type InventoryItem,
  type Meal,
  type Member,
  type Purchase,
} from '../types'

export const DEMO_INVITE_CODE = 'PF48XD'
export const MEMBER_COLORS = ['#cfe0e2', '#d9d2e9', '#ead1dc', '#fff2cc', '#d9ead3', '#fce5cd']

export interface Db {
  user: CurrentUser | null
  household: Household | null
  members: Member[]
  inventory: InventoryItem[]
  meals: Meal[]
  grocery: GroceryItem[]
  purchases: Purchase[]
}

export const db: Db = {
  user: null,
  household: null,
  members: [],
  inventory: [],
  meals: [],
  grocery: [],
  purchases: [],
}

export function resetDb(): void {
  Object.assign(db, {
    user: null,
    household: null,
    members: [],
    inventory: [],
    meals: [],
    grocery: [],
    purchases: [],
  })
}

const T = 'm-tyler'
const C = 'm-chloe'
const L = 'm-liam'
const M = 'm-maya'

function inv(
  name: string,
  quantity: string,
  boughtDaysAgo: number,
  expiresInDays: number | null,
  ownerId: string,
): InventoryItem {
  return {
    id: uid('inv'),
    name,
    quantity,
    boughtAt: isoDaysAgo(boughtDaysAgo),
    expiresAt: expiresInDays === null ? null : dateOnlyInDays(expiresInDays),
    ownerId,
  }
}

function buy(itemName: string, price: number, buyerId: string, daysAgo: number): Purchase {
  return { id: uid('pur'), itemName, price, buyerId, date: isoDaysAgoThisMonth(daysAgo) }
}

/** Loads the sample household ("Apartment 4B") that the invite code PF48XD joins. Leaves db.user alone. */
export function loadDemoData(): void {
  Object.assign(db, {
    household: { id: 'h-demo', name: 'Apartment 4B', inviteCode: DEMO_INVITE_CODE },
    members: [
      { id: T, name: 'Tyler', color: MEMBER_COLORS[0] },
      { id: C, name: 'Chloe', color: MEMBER_COLORS[1] },
      { id: L, name: 'Liam', color: MEMBER_COLORS[2] },
      { id: M, name: 'Maya', color: MEMBER_COLORS[3] },
    ],
    inventory: [
      inv('Chicken Breast', '6 breasts', 4, 5, T),
      inv('Salmon Fillet', '2 fillets', 1, 4, C),
      inv('Avocado', '1 avocado', 1, 4, C),
      inv('Frozen Pizza', '2 pizzas', 8, 90, M),
      inv('Energy Drinks', '24 cans', 0, 300, L),
      inv('Lettuce', '1 head', 14, 1, L),
      inv('Broccoli', '2 crowns', 3, 6, T),
      inv('Garlic', '1 bulb', 6, 30, T),
      inv('Green Beans', '1 bag', 5, 7, M),
      inv('Asparagus', '1 bunch', 1, 5, C),
      inv('White Rice', '1 bag', 12, 365, M),
      inv('Olive Oil', '1 bottle', 20, 300, C),
      inv('Tortilla Chips', '1 bag', 2, 30, L),
      inv('Salsa', '1 jar', 2, 60, L),
      inv('Ground Beef', '1 lb', 3, 3, T),
      inv('Beef Broth', '1 carton', 15, 120, M),
    ],
    meals: [
      {
        id: uid('meal'),
        name: 'Stir-Fry',
        days: ['Tuesday'],
        times: ['Lunch'],
        ingredients: ['Garlic', 'Ginger', 'Green Onion', 'Broccoli', 'Egg', 'Chicken Breast', 'Soy Sauce'],
        createdById: T,
      },
      {
        id: uid('meal'),
        name: 'Salmon Din :)',
        days: ['Thursday'],
        times: ['Dinner'],
        ingredients: ['Salmon Fillet', 'Asparagus', 'White Rice', 'Garlic', 'Olive Oil'],
        createdById: C,
      },
    ],
    grocery: [
      { id: uid('gro'), name: 'Ginger', quantity: '1 piece', addedBy: FRIDGR_ID },
      { id: uid('gro'), name: 'Soy Sauce', quantity: '1 bottle', addedBy: FRIDGR_ID },
      { id: uid('gro'), name: 'Ramen', quantity: '12 pack', addedBy: L },
      { id: uid('gro'), name: 'Green Onion', quantity: '4 stalks', addedBy: FRIDGR_ID },
      { id: uid('gro'), name: 'Eggs', quantity: '1 dozen', addedBy: FRIDGR_ID },
      { id: uid('gro'), name: 'Gatorade', quantity: '6 pack', addedBy: C },
      { id: uid('gro'), name: 'Box Cake Mix', quantity: '1 box', addedBy: C },
    ],
    // Monthly totals: Tyler $64.23, Chloe $103.48, Liam $114.19, Maya $74.93
    purchases: [
      buy('Costco run', 44.95, T, 7),
      buy('Garlic', 1.29, T, 6),
      buy('Chicken Breast', 14.5, T, 4),
      buy('Broccoli', 3.49, T, 3),
      buy('Weekly groceries', 68.02, C, 9),
      buy('Olive Oil', 9.99, C, 5),
      buy('Asparagus', 4.49, C, 2),
      buy('Avocado', 1.99, C, 1),
      buy('Salmon Fillet', 18.99, C, 1),
      buy('Bulk order', 66.43, L, 8),
      buy('Lettuce', 2.49, L, 6),
      buy('Tortilla Chips', 4.29, L, 2),
      buy('Salsa', 3.99, L, 2),
      buy('Energy Drinks', 36.99, L, 0),
      buy('Beef Broth', 53.47, M, 10),
      buy('White Rice', 6.49, M, 7),
      buy('Green Beans', 2.99, M, 5),
      buy('Frozen Pizza', 11.98, M, 3),
    ],
  } satisfies Partial<Db>)
}
