const mongoose = require('mongoose');
const jsonPlugin = require('./plugin');
const { Schema } = mongoose;

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TIMES = ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Other'];
const COLORS = ['#cfe0e2', '#d9d2e9', '#ead1dc', '#fff2cc', '#d9ead3', '#fce5cd'];

function make(name, definition, options = {}) {
  const schema = new Schema(definition, options);
  schema.plugin(jsonPlugin);
  return mongoose.model(name, schema);
}

const hh = { type: String, required: true, index: true }; // household id, scopes every query

const User = make('User', {
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true },
  household: { type: String, default: null },
  color: { type: String, default: COLORS[0] },
}, { timestamps: { createdAt: 'dateCreated', updatedAt: false } });

const Household = make('Household', {
  name: { type: String, required: true, trim: true },
  inviteCode: { type: String, required: true, unique: true },
}, { timestamps: { createdAt: 'dateCreated', updatedAt: false } });

const InventoryItem = make('InventoryItem', {
  household: hh,
  name: { type: String, required: true, trim: true },
  quantity: { type: String, default: '1' },
  boughtAt: { type: Date, default: Date.now },
  expiresAt: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
  ownerId: { type: String, required: true },
});

const Meal = make('Meal', {
  household: hh,
  name: { type: String, required: true, trim: true },
  days: { type: [{ type: String, enum: DAYS }], validate: (v) => v.length > 0 },
  times: { type: [{ type: String, enum: TIMES }], validate: (v) => v.length > 0 },
  ingredients: { type: [String], default: [] },
  createdById: { type: String, required: true },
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
});

module.exports = { User, Household, InventoryItem, Meal, GroceryItem, Purchase, DAYS, TIMES, COLORS };
