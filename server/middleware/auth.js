const { User } = require('../models');
const { ApiError, wrap } = require('../utils/api');
const { verifyToken } = require('../utils/auth');

/** Requires a valid `Authorization: Bearer <token>` header. Sets req.user. */
const requireAuth = wrap(async (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
  const userId = m && verifyToken(m[1]);
  const user = userId && (await User.findById(userId));
  if (!user) throw new ApiError(401, 'Please log in to continue.');
  req.user = user;
  next();
});

/** requireAuth + the user must belong to a household. Sets req.householdId. */
const requireHousehold = [requireAuth, (req, res, next) => {
  if (!req.user.household) return next(new ApiError(403, 'Create or join a household first.'));
  req.householdId = req.user.household;
  next();
}];

module.exports = { requireAuth, requireHousehold };
