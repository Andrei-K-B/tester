module.exports = function rateLimit({ windowMs = 15 * 60_000, max = 20, getLimits } = {}) {
  const defaults = { windowMs, max };
  const hits = new Map();
  let nextCleanup = 0;
  let currentWindowMs = windowMs;

  return async (req, res, next) => {
    const limits = getLimits ? await getLimits() : defaults;
    const now = Date.now();

    if (limits.windowMs !== currentWindowMs) {
      hits.clear();
      currentWindowMs = limits.windowMs;
      nextCleanup = 0;
    }

    if (now >= nextCleanup) {
      for (const [ip, hit] of hits) {
        if (hit.reset <= now) hits.delete(ip);
      }
      nextCleanup = now + Math.min(currentWindowMs, 60_000);
    }

    const previous = hits.get(req.ip);
    const hit = previous?.reset > now ? previous : { n: 0, reset: now + currentWindowMs };
    if (hit.n >= limits.max) {
      res.set('Retry-After', String(Math.ceil((hit.reset - now) / 1000)));
      return res.status(429).json({ message: 'Too many attempts. Please try again later.', data: {} });
    }

    hit.n += 1;
    hits.set(req.ip, hit);
    next();
  };
};
