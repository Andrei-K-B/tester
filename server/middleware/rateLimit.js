// Tiny in-memory limiter to slow down password guessing on /auth routes.
const hits = new Map();
module.exports = function rateLimit({ windowMs = 15 * 60_000, max = 20 } = {}) {
  return (req, res, next) => {
    const key = req.ip, now = Date.now();
    const rec = hits.get(key) && hits.get(key).reset > now ? hits.get(key) : { n: 0, reset: now + windowMs };
    rec.n += 1; hits.set(key, rec);
    if (rec.n > max) return res.status(429).json({ message: 'Too many attempts. Please wait a few minutes and try again.', data: {} });
    next();
  };
};
