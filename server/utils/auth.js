// Dependency-free auth primitives built on Node's crypto module.
//  - Passwords: scrypt with a per-user random salt (memory-hard, recommended by OWASP).
//  - Tokens: compact HS256 JWT signed with JWT_SECRET, 7 day expiry.
const crypto = require('crypto');

const b64 = (b) => Buffer.from(b).toString('base64url');
const TOKEN_TTL_S = 60 * 60 * 24 * 7;

function secret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    throw new Error('JWT_SECRET must be set (16+ characters).');
  }
  return process.env.JWT_SECRET;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

function signToken(userId) {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S }));
  const sig = crypto.createHmac('sha256', secret()).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

/** Returns the user id, or null for a bad/expired/forged token. */
function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const expected = crypto.createHmac('sha256', secret()).update(`${parts[0]}.${parts[1]}`).digest();
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return typeof sub === 'string' && exp > Date.now() / 1000 ? sub : null;
  } catch { return null; }
}

const inviteCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
  return Array.from(crypto.randomBytes(6), (b) => chars[b % chars.length]).join('');
};

module.exports = { hashPassword, verifyPassword, signToken, verifyToken, inviteCode };
