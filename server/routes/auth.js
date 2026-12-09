const express = require('express');
const { User, Household, SignupRateLimitSetting } = require('../models');
const { ApiError, send, wrap, bodyOf, str } = require('../utils/api');
const { hashPassword, verifyPassword, signToken } = require('../utils/auth');
const { requireAuth } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const signupLimits = require('../utils/signupLimits');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const getSignupLimits = signupLimits(() => SignupRateLimitSetting.findById('signupRateLimit').lean().maxTimeMS(1000));

const titleCase = (s) => s.split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');
const nameFromEmail = (email) => titleCase(email.split('@')[0].replace(/[._-]+/g, ' ').trim()) || 'Roommate';

async function session(user) {
  const household = user.household ? await Household.findById(user.household) : null;
  return {
    user: { id: String(user._id), email: user.email, name: user.name },
    household: household || null,
  };
}

function credentials(req) {
  const body = bodyOf(req);
  const email = str(body.email, 'Email', { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ApiError(400, 'That doesn’t look like an email address.');
  if (typeof body.password !== 'string' || !body.password) throw new ApiError(400, 'Password is required.');
  return { email, password: body.password, body };
}

router.post('/signup', rateLimit({ getLimits: getSignupLimits }), wrap(async (req, res) => {
  const { email, password, body } = credentials(req);
  if (password.length < 8) throw new ApiError(400, 'Use at least 8 characters for your password.');
  if (password.length > 200) throw new ApiError(400, 'That password is too long.');
  if (await User.exists({ email })) throw new ApiError(409, 'An account with that email already exists. Try logging in.');
  const name = str(body.name, 'Name', { max: 60, required: false }) || nameFromEmail(email);
  const user = await User.create({ email, name, passwordHash: hashPassword(password) });
  send(res, 201, 'Account created.', { token: signToken(String(user._id)), ...(await session(user)) });
}));

router.post('/login', rateLimit(), wrap(async (req, res) => {
  const { email, password } = credentials(req);
  const user = await User.findOne({ email });
  // Same message for unknown email and wrong password, so attackers can't probe which emails exist.
  if (!user || !verifyPassword(password, user.passwordHash)) throw new ApiError(401, 'Incorrect email or password.');
  send(res, 200, 'Logged in.', { token: signToken(String(user._id)), ...(await session(user)) });
}));

router.get('/me', requireAuth, wrap(async (req, res) => send(res, 200, 'OK', await session(req.user))));

// Tokens are stateless; the client discards its token. Endpoint exists so the API is symmetrical.
router.post('/logout', (req, res) => res.status(204).end());

module.exports = router;
