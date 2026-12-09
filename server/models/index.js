const mongoose = require('mongoose');
const jsonPlugin = require('./plugin');
const { Schema } = mongoose;

const TIMES = ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Other'];
const COLORS = ['#cfe0e2', '#d9d2e9', '#ead1dc', '#fff2cc', '#d9ead3', '#fce5cd'];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function make(name, definition, options = {}) {
  const schema = new Schema(definition, options);
  schema.plugin(jsonPlugin);
  return mongoose.model(name, schema);
}

const hh = { type: String, required: true, index: true }; // household id, scopes every query
const nonEmpty = (v) => Array.isArray(v) && v.length > 0;

const User = make('User', {
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true },
  household: { type: String, default: null },
  color: { type: String, default: COLORS[0] },
}, { timestamps: { createdAt: 'dateCreated', updatedAt: false } });

const SignupRateLimitSetting = make('SignupRateLimitSetting', {
  _id: String,
  maxAttempts: Number,
  windowMinutes: Number,
}, { collection: 'settings', versionKey: false });

const Household = make('Household', {
  name: { type: String, required: true, trim: true },
  inviteCode: { type: String, required: true, unique: true },
  // Can remove members and issue a new invite code. Passes to another member when they leave.
  ownerId: { type: String, required: true },
}, { timestamps: { createdAt: 'dateCreated', updatedAt: false } });

const InventoryItem = make('InventoryItem', {
  household: hh,
  name: { type: String, required: true, trim: true },
  quantity: { type: String, default: '1' },
  boughtAt: { type: Date, default: Date.now },
  expiresAt: { type: String, default: null, match: DATE_ONLY },
  ownerId: { type: String, required: true },
});

const Meal = make('Meal', {
  household: hh,
  name: { type: String, required: true, trim: true },
  // Calendar days (YYYY-MM-DD) the meal is planned for.
  dates: { type: [{ type: String, match: DATE_ONLY }], validate: nonEmpty },
  times: { type: [{ type: String, enum: TIMES }], validate: nonEmpty },
  ingredients: { type: [String], default: [] },
  createdById: { type: String, required: true },
  // Subset of `dates` someone marked as cooked.
  cooked: { type: [{ type: String, match: DATE_ONLY }], default: [] },
});

const GroceryItem = make('GroceryItem', {
  household: hh,
  name: { type: String, required: true, trim: true },
  quantity: { type: String, default: '1' },
  addedBy: { type: String, required: true }, // user id, or "fridgr" when auto-added from a meal
});

const Purchase = make('Purchase', {
  household: hh,
  itemName: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0.01 },
  buyerId: { type: String, required: true },
  date: { type: Date, default: Date.now },
  // Member ids sharing the cost equally, fixed when the purchase is logged. [buyerId] means personal.
  splitAmong: { type: [String], validate: nonEmpty },
});

// A payment between roommates that pays down what one owes the other.
const Settlement = make('Settlement', {
  household: hh,
  fromId: { type: String, required: true },
  toId: { type: String, required: true },
  amount: { type: Number, required: true, min: 0.01 },
  date: { type: Date, default: Date.now },
  createdById: { type: String, required: true },
});

module.exports = { User, SignupRateLimitSetting, Household, InventoryItem, Meal, GroceryItem, Purchase, Settlement, TIMES, COLORS };
