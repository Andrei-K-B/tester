const express = require('express');
const { User, InventoryItem, Meal, GroceryItem, Purchase, Settlement } = require('../models');
const { ApiError, send, wrap, bodyOf, str, id } = require('../utils/api');
const { normalizeName } = require('../utils/text');
const v = require('../utils/validate');
const { requireHousehold } = require('../middleware/auth');

const FRIDGR_ID = 'fridgr';
const router = express.Router();
// Only gate this router's own paths: it is mounted at /api, so a bare router.use() would demand a login
// for every unmatched /api/* path and hide the 404 handler behind a 401.
router.use(['/inventory', '/meals', '/grocery', '/settlements'], requireHousehold);

// Looks up a document inside the caller's household only: other households' ids are indistinguishable from missing.
async function owned(Model, req, label, docId = req.params.id) {
  const doc = await Model.findOne({ _id: id(docId, label), household: req.householdId });
  if (!doc) throw new ApiError(404, `${label} not found.`);
  return doc;
}

const memberIds = async (req) => (await User.find({ household: req.householdId }, '_id')).map((u) => String(u._id));

async function assertMember(req, userId, message) {
  if (!(await User.exists({ _id: id(userId, 'Member'), household: req.householdId }))) throw new ApiError(400, message);
}

/** Logs a purchase split equally among everyone in the household now, or only the buyer when personal. */
async function logPurchase(req, { itemName, price, buyerId, date, personal }, session) {
  const splitAmong = personal ? [buyerId] : await memberIds(req);
  return Purchase.create([{ household: req.householdId, itemName, price, buyerId, date, splitAmong }], { session });
}

// ── Inventory ───────────────────────────────────────────────────────────────
router.post('/inventory', wrap(async (req, res) => {
  const b = bodyOf(req);
  const input = {
    name: str(b.name, 'Item name'),
    quantity: str(b.quantity, 'Quantity', { max: 60, required: false }) || '1',
    expiresAt: v.dateOnly(b.expiresAt),
  };
  const price = v.price(b.price);
  const personal = v.flag(b.personal, 'Personal');
  const me = String(req.user._id);
  let item;
  await InventoryItem.db.transaction(async (session) => {
    item = (await InventoryItem.create([{ ...input, household: req.householdId, ownerId: me }], { session }))[0];
    if (price) await logPurchase(req, { itemName: input.name, price, buyerId: me, date: item.boughtAt, personal }, session);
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
  const input = { name: str(b.name, 'Meal name'), dates: v.dates(b.dates), times: v.times(b.times), ingredients: v.ingredients(b.ingredients) };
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

// ?date=YYYY-MM-DD removes just that day; without it (or on the meal's last day) the whole meal goes.
router.delete('/meals/:id', wrap(async (req, res) => {
  const meal = await owned(Meal, req, 'Meal');
  const date = v.dateOnly(req.query.date, 'Day');
  if (date && meal.dates.length > 1) {
    if (!meal.dates.includes(date)) throw new ApiError(404, 'That meal isn’t planned for that day.');
    meal.dates = meal.dates.filter((d) => d !== date);
    meal.cooked = meal.cooked.filter((d) => d !== date);
    await meal.save();
  } else {
    await meal.deleteOne();
  }
  res.status(204).end();
}));

// Marks one day of a meal as cooked and updates what it used: { date, items: [{ id, quantity }] }.
// quantity: null removes the inventory item (used up); a string replaces its quantity (some left).
router.post('/meals/:id/cooked', wrap(async (req, res) => {
  const b = bodyOf(req);
  const meal = await owned(Meal, req, 'Meal');
  const date = v.dateOnly(b.date, 'Day');
  if (!date || !meal.dates.includes(date)) throw new ApiError(400, 'That meal isn’t planned for that day.');
  if (meal.cooked.includes(date)) throw new ApiError(409, 'Someone already marked this meal as cooked.');
  const list = b.items === undefined ? [] : b.items;
  if (!Array.isArray(list) || list.length > 50) throw new ApiError(400, 'Items must be a list of at most 50.');
  const changes = list.map((x) => {
    if (!x || typeof x !== 'object') throw new ApiError(400, 'Each item needs an id.');
    return { id: id(x.id, 'Item'), quantity: x.quantity === null ? null : str(x.quantity, 'Quantity', { max: 60 }) };
  });
  if (new Set(changes.map((c) => c.id)).size !== changes.length) throw new ApiError(400, 'Each item can only be listed once.');

  await Meal.db.transaction(async (session) => {
    for (const c of changes) {
      const filter = { _id: c.id, household: req.householdId };
      const done = c.quantity === null
        ? await InventoryItem.deleteOne(filter, { session }).then((r) => r.deletedCount)
        : await InventoryItem.updateOne(filter, { quantity: c.quantity }, { session }).then((r) => r.matchedCount);
      if (!done) throw new ApiError(404, 'One of those items is no longer in your inventory. Refresh and try again.');
    }
    // Conditional update so two roommates pressing "Cooked it" at once can't both apply their changes.
    const r = await Meal.updateOne({ _id: meal._id, cooked: { $ne: date } }, { $push: { cooked: date } }, { session });
    if (!r.modifiedCount) throw new ApiError(409, 'Someone already marked this meal as cooked.');
  });
  send(res, 200, 'Meal cooked.', await Meal.findById(meal._id));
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
  await assertMember(req, buyerId, 'The buyer must be a member of your household.');
  const price = v.price(b.price);
  const expiresAt = v.dateOnly(b.expiresAt);
  const personal = v.flag(b.personal, 'Personal');
  let item;
  await GroceryItem.db.transaction(async (session) => {
    const gone = await GroceryItem.findOneAndDelete({ _id: g._id, household: req.householdId }, { session });
    if (!gone) throw new ApiError(404, 'Grocery item not found.'); // someone else bought it first
    item = (await InventoryItem.create([{ household: req.householdId, name: g.name, quantity: g.quantity, expiresAt, ownerId: buyerId }], { session }))[0];
    if (price) await logPurchase(req, { itemName: g.name, price, buyerId, date: item.boughtAt, personal }, session);
  });
  send(res, 201, 'Moved to inventory.', item);
}));

// ── Settle up ───────────────────────────────────────────────────────────────
// Records that one roommate paid another. Only the payer or the person paid can record or undo it.
router.post('/settlements', wrap(async (req, res) => {
  const b = bodyOf(req);
  const me = String(req.user._id);
  const fromId = b.fromId === undefined ? me : b.fromId;
  const toId = b.toId;
  if (fromId !== me && toId !== me) throw new ApiError(403, 'You can only record payments you made or received.');
  if (fromId === toId) throw new ApiError(400, 'Pick two different people.');
  await assertMember(req, fromId, 'Both people must be members of your household.');
  await assertMember(req, toId, 'Both people must be members of your household.');
  const settlement = await Settlement.create({
    household: req.householdId, fromId, toId, amount: v.amount(b.amount), createdById: me,
  });
  send(res, 201, 'Payment recorded.', settlement);
}));

router.delete('/settlements/:id', wrap(async (req, res) => {
  const s = await owned(Settlement, req, 'Payment');
  const me = String(req.user._id);
  if (s.fromId !== me && s.toId !== me) throw new ApiError(403, 'Only the people in a payment can undo it.');
  await s.deleteOne();
  res.status(204).end();
}));

module.exports = router;
