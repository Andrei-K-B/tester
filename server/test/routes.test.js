// Request validation for the household-scoped routes. No database: the user and household lookups are
// stubbed, and every case here is rejected before a query would run.
process.env.JWT_SECRET = 'test-secret-test-secret';
const test = require('node:test');
const assert = require('node:assert');
const { User, Household } = require('../models');
const auth = require('../utils/auth');
const app = require('../server');

const ME = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const THIRD = 'cccccccccccccccccccccccc';
const HOUSEHOLD = 'dddddddddddddddddddddddd';

let server, base, owner;
const headers = { Authorization: `Bearer ${auth.signToken(ME)}`, 'Content-Type': 'application/json' };
const call = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, message: r.status === 204 ? '' : (await r.json()).message };
};

test.before(() => {
  User.findById = async (id) => ({ _id: id, email: 'me@example.com', name: 'Me', household: HOUSEHOLD, save: async () => {} });
  Household.findById = async () => ({ _id: HOUSEHOLD, name: 'Flat', inviteCode: 'ABCDEF', ownerId: owner });
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
test.after(() => server.close());

test('settlements: only the payer or payee can record, between two different people', async () => {
  let r = await call('POST', '/settlements', { fromId: OTHER, toId: THIRD, amount: 5 });
  assert.strictEqual(r.status, 403);
  assert.match(r.message, /payments you made or received/);
  r = await call('POST', '/settlements', { toId: ME, amount: 5 }); // fromId defaults to me
  assert.strictEqual(r.status, 400);
  assert.match(r.message, /two different people/);
  r = await call('DELETE', '/settlements/not-an-id');
  assert.strictEqual(r.status, 404);
});

test('meals: need real calendar days and a meal time', async () => {
  let r = await call('POST', '/meals', { name: 'Tacos', dates: [], times: ['Dinner'] });
  assert.strictEqual(r.status, 400);
  assert.match(r.message, /at least one day/);
  r = await call('POST', '/meals', { name: 'Tacos', dates: ['Monday'], times: ['Dinner'] });
  assert.match(r.message, /YYYY-MM-DD/);
  r = await call('POST', '/meals', { name: 'Tacos', dates: ['2026-02-30'], times: ['Dinner'] });
  assert.match(r.message, /not a real date/);
  r = await call('POST', '/meals', { name: 'Tacos', dates: ['2026-12-10'], times: ['Midnight snack'] });
  assert.match(r.message, /not a valid meal time/);
  r = await call('DELETE', '/meals/not-an-id?date=2026-12-10');
  assert.strictEqual(r.status, 404);
  r = await call('POST', '/meals/not-an-id/cooked', { date: '2026-12-10', items: [] });
  assert.strictEqual(r.status, 404);
});

test('purchases: "personal" must be true or false', async () => {
  let r = await call('POST', '/inventory', { name: 'Milk', price: 3, personal: 'yes' });
  assert.strictEqual(r.status, 400);
  assert.match(r.message, /true or false/);
  r = await call('POST', '/grocery/not-an-id/bought', { price: 3, personal: true });
  assert.strictEqual(r.status, 404);
});

test('household: only the owner can remove members or get a new code', async () => {
  owner = OTHER;
  let r = await call('POST', `/household/members/${THIRD}/remove`);
  assert.strictEqual(r.status, 403);
  assert.match(r.message, /owner/);
  r = await call('POST', '/household/invite-code');
  assert.strictEqual(r.status, 403);

  owner = ME;
  r = await call('POST', `/household/members/${ME}/remove`);
  assert.strictEqual(r.status, 400);
  assert.match(r.message, /leave the household/);
  r = await call('POST', '/household/members/not-an-id/remove');
  assert.strictEqual(r.status, 404);
});
