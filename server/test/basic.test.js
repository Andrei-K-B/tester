// Runs without a database: covers crypto helpers, validators and the auth gate.
process.env.JWT_SECRET = 'test-secret-test-secret';
const test = require('node:test');
const assert = require('node:assert');
const auth = require('../utils/auth');
const v = require('../utils/validate');
const app = require('../server');

test('password hashing verifies and salts', () => {
  const a = auth.hashPassword('hunter2hunter2'), b = auth.hashPassword('hunter2hunter2');
  assert.notStrictEqual(a, b);
  assert.ok(auth.verifyPassword('hunter2hunter2', a));
  assert.ok(!auth.verifyPassword('wrong', a));
});

test('tokens round-trip and reject tampering', () => {
  const t = auth.signToken('abc123');
  assert.strictEqual(auth.verifyToken(t), 'abc123');
  const [h, , s] = t.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: 'someone-else', exp: 9999999999 })).toString('base64url');
  assert.strictEqual(auth.verifyToken(`${h}.${forged}.${s}`), null);
  assert.strictEqual(auth.verifyToken('garbage'), null);
});

test('validators', () => {
  assert.strictEqual(v.dateOnly('2026-12-31'), '2026-12-31');
  assert.throws(() => v.dateOnly('2026-02-30'));
  assert.throws(() => v.dateOnly('12/31/2026'));
  assert.strictEqual(v.price(2.345), 2.35);
  assert.throws(() => v.price(-1));
  assert.deepStrictEqual(v.dates(['2026-12-10', '2026-12-08', '2026-12-10']), ['2026-12-08', '2026-12-10']);
  assert.throws(() => v.dates([]), /at least one day/);
  assert.throws(() => v.dates(['Monday']), /YYYY-MM-DD/);
  assert.strictEqual(v.amount(12.5), 12.5);
  assert.throws(() => v.amount(0), /at least/);
  assert.throws(() => v.amount(undefined), /at least/);
  assert.strictEqual(v.flag(undefined, 'Personal'), false);
  assert.strictEqual(v.flag(true, 'Personal'), true);
  assert.throws(() => v.flag('yes', 'Personal'), /true or false/);
});

test('HTTP: gate, 404 and bad JSON', async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    let r = await fetch(base); assert.strictEqual(r.status, 200);
    r = await fetch(`${base}/inventory`); assert.strictEqual(r.status, 401);
    assert.match((await r.json()).message, /log in/i);
    r = await fetch(`${base}/household/snapshot`, { headers: { Authorization: 'Bearer nope' } }); assert.strictEqual(r.status, 401);
    r = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
    assert.strictEqual(r.status, 400);
    r = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nope' }) });
    assert.strictEqual(r.status, 400);
    r = await fetch(`${base}/auth/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@b.co', password: 'short' }) });
    assert.strictEqual(r.status, 400);
  } finally { server.close(); }
});

// Regression: wrap() used to drop `next`, so every authenticated request 500'd, and ApiErrors raised by
// plain middleware reached the global handler as 500s. Stubs the user lookup so no database is needed.
test('HTTP: a valid token reaches the route; no household is 403; unknown paths are 404', async (t) => {
  const { User } = require('../models');
  const realFindById = User.findById;
  User.findById = async (userId) => ({ _id: userId, email: 'a@b.co', name: 'A', household: null });
  t.after(() => { User.findById = realFindById; });

  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const headers = { Authorization: `Bearer ${auth.signToken('aaaaaaaaaaaaaaaaaaaaaaaa')}` };
  try {
    let r = await fetch(`${base}/auth/me`, { headers });
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await r.json()).data.household, null);
    r = await fetch(`${base}/household/snapshot`, { headers }); assert.strictEqual(r.status, 403);
    r = await fetch(`${base}/inventory`, { method: 'POST', headers }); assert.strictEqual(r.status, 403);
    r = await fetch(`${base}/no-such-thing`); assert.strictEqual(r.status, 404);
    r = await fetch(`${base}/household/no-such-thing`, { headers }); assert.strictEqual(r.status, 404);
  } finally { server.close(); }
});
