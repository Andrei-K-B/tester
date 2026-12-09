const test = require('node:test');
const assert = require('node:assert/strict');
const rateLimit = require('../middleware/rateLimit');
const signupLimits = require('../utils/signupLimits');

async function request(limiter, ip) {
  const result = { status: undefined, headers: {} };
  const response = {
    set(name, value) { result.headers[name] = value; return this; },
    status(status) { result.status = status; return this; },
    json() {},
  };
  await limiter({ ip }, response, () => { result.status = 200; });
  return result;
}

test('signup has its own per-IP quota and preserves the login quota', async () => {
  const signup = rateLimit({ getLimits: signupLimits(async () => null) });
  const login = rateLimit();
  const ip = '192.0.2.1';

  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal((await request(signup, ip)).status, 200);
  }
  assert.equal((await request(signup, ip)).status, 429);
  assert.equal((await request(signup, '192.0.2.2')).status, 200);

  for (let attempt = 0; attempt < 20; attempt++) {
    assert.equal((await request(login, ip)).status, 200);
  }
  assert.equal((await request(login, ip)).status, 429);
});

test('a rejected request reports when the original window ends', async () => {
  const originalNow = Date.now;
  let now = 1000;
  Date.now = () => now;

  try {
    const limiter = rateLimit({ max: 1, windowMs: 5000 });
    const ip = '192.0.2.1';
    assert.equal((await request(limiter, ip)).status, 200);

    now = 4500;
    assert.deepEqual(await request(limiter, ip), { status: 429, headers: { 'Retry-After': '2' } });

    now = 6000;
    assert.equal((await request(limiter, ip)).status, 200);
  } finally {
    Date.now = originalNow;
  }
});

test('signup reloads Atlas edits after the cache expires and applies them to new requests', async () => {
  const originalNow = Date.now;
  let now = 1000;
  Date.now = () => now;

  try {
    let settings = null;
    let reads = 0;
    const getLimits = signupLimits(async () => { reads += 1; return settings; });
    const signup = rateLimit({ getLimits });
    const ip = '192.0.2.1';

    const first = await Promise.all([request(signup, ip), request(signup, ip)]);
    assert.deepEqual(first.map(({ status }) => status), [200, 200]);
    assert.equal(reads, 1);

    settings = { maxAttempts: 2, windowMinutes: 15 };
    now = 10_999;
    assert.equal((await request(signup, ip)).status, 200);
    now = 11_000;
    assert.equal((await request(signup, ip)).status, 429);
    assert.equal(reads, 2);

    settings = { maxAttempts: 1, windowMinutes: 1 };
    now = 21_000;
    assert.equal((await request(signup, ip)).status, 200);
    assert.deepEqual(await request(signup, ip), { status: 429, headers: { 'Retry-After': '60' } });
  } finally {
    Date.now = originalNow;
  }
});

test('signup keeps the last good settings through invalid edits and database read errors', async () => {
  const originalNow = Date.now;
  const originalWarn = console.warn;
  let now = 1000;
  const warnings = [];
  Date.now = () => now;
  console.warn = (message) => { warnings.push(message); };

  try {
    let read = () => ({ maxAttempts: 8, windowMinutes: 20 });
    const getLimits = signupLimits(() => read());
    assert.deepEqual(await getLimits(), { max: 8, windowMs: 1_200_000 });

    read = () => ({ maxAttempts: '8', windowMinutes: 0 });
    now += 10_000;
    assert.deepEqual(await getLimits(), { max: 8, windowMs: 1_200_000 });

    read = () => { throw new Error('unavailable'); };
    now += 10_000;
    assert.deepEqual(await getLimits(), { max: 8, windowMs: 1_200_000 });
    assert.equal(warnings.length, 2);

    read = () => null;
    now += 10_000;
    assert.deepEqual(await getLimits(), { max: 5, windowMs: 900_000 });
  } finally {
    Date.now = originalNow;
    console.warn = originalWarn;
  }
});
