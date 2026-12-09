const express = require('express');
const { InventoryItem, Meal, GroceryItem, Purchase } = require('../models');
const { ApiError, send, wrap, bodyOf, str, id } = require('../utils/api');
const { normalizeName } = require('../utils/text');
const v = require('../utils/validate');
const { requireHousehold } = require('../middleware/auth');

const FRIDGR_ID = 'fridgr';
const router = express.Router();
// Only gate this router's own paths: it is mounted at /api, so a bare router.use() would demand a login
// for every unmatched /api/* path and hide the 404 handler behind a 401.
router.use(['/inventory', '/meals', '/grocery'], requireHousehold);

// Looks up a document inside the caller's household only: other households' ids are indistinguishable from missing.
async function owned(Model, req, label) {
  const doc = await Model.findOne({ _id: id(req.params.id, label), household: req.householdId });
  if (!doc) throw new ApiError(404, `${label} not found.`);
  return doc;
}

const logPurchase = (req, itemName, price, buyerId, date, session) =>
  Purchase.create([{ household: req.householdId, itemName, price, buyerId, date }], { session });

const assertMember = async (req, userId) => {
  const { User } = require('../models');
  if (!(await User.exists({ _id: id(userId, 'Buyer'), household: req.householdId }))) {
    throw new ApiError(400, 'The buyer must be a member of your household.');
  }
};

// ── Inventory ───────────────────────────────────────────────────────────────
router.post('/inventory', wrap(async (req, res) => {
  const b = bodyOf(req);
  const input = {
    name: str(b.name, 'Item name'),
    quantity: str(b.quantity, 'Quantity', { max: 60, required: false }) || '1',
    expiresAt: v.dateOnly(b.expiresAt),
  };
  const priceVal = v.price(b.price);
  let item;
  await InventoryItem.db.transaction(async (session) => {
    item = (await InventoryItem.create([{ ...input, household: req.householdId, ownerId: String(req.user._id) }], { session }))[0];
    if (priceVal) await logPurchase(req, input.name, priceVal, String(req.user._id), item.boughtAt, session);
  });
  send(res, 201, 'Item added.', item);
}));

router.put('/inventory/:id', wrap(async (req, res) => {
  const item = await owned(InventoryItem, req, 'Item');
  const b = bodyOf(req);
  if (b.name !== undefined) item.name = str(b.name, 'Item name');
  if (b.quantity !== undefined) item.quantity = str(b.quantity, 'Quantity', { max: 60, required: false }) || '1';
  if (b.expiresAt !== undefined) item.expiresAt = v.dateOnly(b.expiresAt);
  await item.save();
  send(res, 200, 'Item updated.', item);
}));

router.delete('/inventory/:id', wrap(async (req, res) => {
  await (await owned(InventoryItem, req, 'Item')).deleteOne();
  res.status(204).end();
}));

// ── Meals (+ grocery auto-add) ──────────────────────────────────────────────
router.post('/meals', wrap(async (req, res) => {
  const b = bodyOf(req);
  const input = { name: str(b.name, 'Meal name'), days: v.days(b.days), times: v.times(b.times), ingredients: v.ingredients(b.ingredients) };
  let meal, added = [];
  await Meal.db.transaction(async (session) => {
    meal = (await Meal.create([{ ...input, household: req.householdId, createdById: String(req.user._id) }], { session }))[0];
    const [inventory, grocery] = await Promise.all([
      InventoryItem.find({ household: req.householdId }).session(session),
      GroceryItem.find({ household: req.householdId }).session(session),
    ]);
    const have = new Set([...inventory, ...grocery].map((i) => normalizeName(i.name)));
    const missing = input.ingredients.filter((ing) => {
      const key = normalizeName(ing);
      if (have.has(key)) return false;
      have.add(key); // dedupe within the meal itself
      return true;
    });
    if (missing.length) {
      added = await GroceryItem.create(missing.map((name) => ({ household: req.householdId, name, quantity: '1', addedBy: FRIDGR_ID })), { session, ordered: true });
    }
  });
  send(res, 201, 'Meal planned.', { meal, addedToGrocery: added });
}));

router.delete('/meals/:id', wrap(async (req, res) => {
  await (await owned(Meal, req, 'Meal')).deleteOne();
  res.status(204).end();
}));

// ── Grocery ─────────────────────────────────────────────────────────────────
router.post('/grocery', wrap(async (req, res) => {
  const b = bodyOf(req);
  const item = await GroceryItem.create({
    household: req.householdId,
    name: str(b.name, 'Item name'),
    quantity: str(b.quantity, 'Quantity', { max: 60, required: false }) || '1',
    addedBy: String(req.user._id),
  });
  send(res, 201, 'Item added.', item);
}));

router.delete('/grocery/:id', wrap(async (req, res) => {
  await (await owned(GroceryItem, req, 'Grocery item')).deleteOne();
  res.status(204).end();
}));

// Moves a grocery item into inventory and logs the purchase, all or nothing.
router.post('/grocery/:id/bought', wrap(async (req, res) => {
  const b = bodyOf(req);
  const g = await owned(GroceryItem, req, 'Grocery item');
  const buyerId = b.buyerId === undefined ? String(req.user._id) : b.buyerId;
  await assertMember(req, buyerId);
  const priceVal = v.price(b.price);
  const expiresAt = v.dateOnly(b.expiresAt);
  let item;
  await GroceryItem.db.transaction(async (session) => {
    const gone = await GroceryItem.findOneAndDelete({ _id: g._id, household: req.householdId }, { session });
    if (!gone) throw new ApiError(404, 'Grocery item not found.'); // someone else bought it first
    item = (await InventoryItem.create([{ household: req.householdId, name: g.name, quantity: g.quantity, expiresAt, ownerId: buyerId }], { session }))[0];
    if (priceVal) await logPurchase(req, g.name, priceVal, buyerId, item.boughtAt, session);
  });
  send(res, 201, 'Moved to inventory.', item);
}));

module.exports = router;
