const express = require('express');
const { User, Household, InventoryItem, Meal, GroceryItem, Purchase, Settlement, COLORS } = require('../models');
const { ApiError, send, wrap, bodyOf, str, id } = require('../utils/api');
const { inviteCode } = require('../utils/auth');
const { requireAuth, requireHousehold } = require('../middleware/auth');

const router = express.Router();
const HOUSEHOLD_DATA = [InventoryItem, Meal, GroceryItem, Purchase, Settlement];

async function nextColor(householdId) {
  const n = await User.countDocuments({ household: householdId });
  return COLORS[n % COLORS.length];
}

/** Loads the caller's household and checks they own it. */
async function ownedHousehold(req) {
  const household = await Household.findById(req.householdId);
  if (!household) throw new ApiError(404, 'Household not found.');
  if (household.ownerId !== String(req.user._id)) throw new ApiError(403, 'Only the household owner can do that.');
  return household;
}

/** Tries a few random invite codes in case one is already taken. */
async function withFreshCode(save) {
  for (let i = 0; i < 5; i++) {
    try { return await save(inviteCode()); } catch (e) { if (e.code !== 11000) throw e; }
  }
  throw new ApiError(500, 'Could not make an invite code. Please try again.');
}

router.post('/', requireAuth, wrap(async (req, res) => {
  if (req.user.household) throw new ApiError(400, 'You are already in a household.');
  const name = str(bodyOf(req).name, 'Household name', { max: 60 });
  const household = await withFreshCode((code) => Household.create({ name, inviteCode: code, ownerId: String(req.user._id) }));
  req.user.household = String(household._id);
  req.user.color = COLORS[0];
  await req.user.save();
  send(res, 201, 'Household created.', household);
}));

router.post('/join', requireAuth, wrap(async (req, res) => {
  if (req.user.household) throw new ApiError(400, 'You are already in a household.');
  const code = str(bodyOf(req).code, 'Invite code', { max: 12 }).toUpperCase();
  const household = await Household.findOne({ inviteCode: code });
  if (!household) throw new ApiError(404, 'We couldn’t find a household with that invite code. Check it and try again.');
  req.user.color = await nextColor(String(household._id));
  req.user.household = String(household._id);
  await req.user.save();
  send(res, 200, 'Joined household.', household);
}));

// Everything the UI needs in one round trip.
router.get('/snapshot', requireHousehold, wrap(async (req, res) => {
  const h = req.householdId;
  const [household, members, inventory, meals, grocery, purchases, settlements] = await Promise.all([
    Household.findById(h),
    User.find({ household: h }).sort({ dateCreated: 1 }),
    InventoryItem.find({ household: h }).sort({ expiresAt: 1, name: 1 }),
    Meal.find({ household: h }),
    GroceryItem.find({ household: h }),
    Purchase.find({ household: h }).sort({ date: -1 }),
    Settlement.find({ household: h }).sort({ date: -1 }),
  ]);
  if (!household) { // deleted out from under this user: treat them as having no household
    req.user.household = null;
    await req.user.save();
    throw new ApiError(403, 'Create or join a household first.');
  }
  send(res, 200, 'OK', {
    household,
    members: members.map((u) => ({ id: String(u._id), name: u.name, color: u.color })),
    inventory, meals, grocery, purchases, settlements,
  });
}));

// Leaving hands ownership to the longest-standing member. The last one out deletes the household and its data.
router.post('/leave', requireHousehold, wrap(async (req, res) => {
  const h = req.householdId, me = String(req.user._id);
  await User.db.transaction(async (session) => {
    await User.updateOne({ _id: me }, { household: null }, { session });
    const rest = await User.find({ household: h }).sort({ dateCreated: 1 }).session(session);
    if (rest.length === 0) {
      await Household.deleteOne({ _id: h }, { session });
      for (const Model of HOUSEHOLD_DATA) await Model.deleteMany({ household: h }, { session });
    } else {
      await Household.updateOne({ _id: h, ownerId: me }, { ownerId: String(rest[0]._id) }, { session });
    }
  });
  res.status(204).end();
}));

// Owner only. The removed member keeps their account and lands back on the create/join screen.
router.post('/members/:id/remove', requireHousehold, wrap(async (req, res) => {
  await ownedHousehold(req);
  const memberId = id(req.params.id, 'Member');
  if (memberId === String(req.user._id)) throw new ApiError(400, 'To remove yourself, leave the household instead.');
  const r = await User.updateOne({ _id: memberId, household: req.householdId }, { household: null });
  if (!r.matchedCount) throw new ApiError(404, 'Member not found.');
  res.status(204).end();
}));

// Owner only. The old code stops working immediately.
router.post('/invite-code', requireHousehold, wrap(async (req, res) => {
  const household = await ownedHousehold(req);
  await withFreshCode(async (code) => { household.inviteCode = code; await household.save(); });
  send(res, 200, 'New invite code ready.', household);
}));

module.exports = router;
