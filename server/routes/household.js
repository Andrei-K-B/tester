const express = require('express');
const { User, Household, InventoryItem, Meal, GroceryItem, Purchase, COLORS } = require('../models');
const { ApiError, send, wrap, bodyOf, str } = require('../utils/api');
const { inviteCode } = require('../utils/auth');
const { requireAuth, requireHousehold } = require('../middleware/auth');

const router = express.Router();
const pub = (h) => ({ id: String(h._id), name: h.name, inviteCode: h.inviteCode });

async function nextColor(householdId) {
  const n = await User.countDocuments({ household: householdId });
  return COLORS[n % COLORS.length];
}

router.post('/', requireAuth, wrap(async (req, res) => {
  if (req.user.household) throw new ApiError(400, 'You are already in a household.');
  const name = str(bodyOf(req).name, 'Household name', { max: 60 });
  let household;
  for (let i = 0; i < 5 && !household; i++) { // retry on the (very unlikely) invite-code collision
    try { household = await Household.create({ name, inviteCode: inviteCode() }); }
    catch (e) { if (e.code !== 11000) throw e; }
  }
  if (!household) throw new ApiError(500, 'Could not create the household. Please try again.');
  req.user.household = String(household._id);
  req.user.color = COLORS[0];
  await req.user.save();
  send(res, 201, 'Household created.', pub(household));
}));

router.post('/join', requireAuth, wrap(async (req, res) => {
  if (req.user.household) throw new ApiError(400, 'You are already in a household.');
  const code = str(bodyOf(req).code, 'Invite code', { max: 12 }).toUpperCase();
  const household = await Household.findOne({ inviteCode: code });
  if (!household) throw new ApiError(404, 'We couldn’t find a household with that invite code. Check it and try again.');
  req.user.color = await nextColor(String(household._id));
  req.user.household = String(household._id);
  await req.user.save();
  send(res, 200, 'Joined household.', pub(household));
}));

// Everything the UI needs in one round trip.
router.get('/snapshot', requireHousehold, wrap(async (req, res) => {
  const h = req.householdId;
  const [household, members, inventory, meals, grocery, purchases] = await Promise.all([
    Household.findById(h),
    User.find({ household: h }).sort({ dateCreated: 1 }),
    InventoryItem.find({ household: h }).sort({ expiresAt: 1, name: 1 }),
    Meal.find({ household: h }),
    GroceryItem.find({ household: h }),
    Purchase.find({ household: h }).sort({ date: -1 }),
  ]);
  send(res, 200, 'OK', {
    household: pub(household),
    members: members.map((u) => ({ id: String(u._id), name: u.name, color: u.color })),
    inventory, meals, grocery, purchases,
  });
}));

router.post('/leave', requireHousehold, wrap(async (req, res) => {
  req.user.household = null;
  await req.user.save();
  res.status(204).end();
}));

module.exports = router;
