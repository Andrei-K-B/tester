const DEFAULT_LIMITS = { max: 5, windowMs: 15 * 60_000 };
const REFRESH_MS = 10_000;

module.exports = function signupLimits(readSettings) {
  let limits = DEFAULT_LIMITS;
  let refreshAt = 0;
  let pending;

  async function refresh() {
    try {
      const settings = await readSettings();
      if (settings === null) {
        limits = DEFAULT_LIMITS;
      } else {
        const { maxAttempts, windowMinutes } = settings;
        const windowMs = typeof windowMinutes === 'number' ? windowMinutes * 60_000 : NaN;
        if (Number.isSafeInteger(maxAttempts) && maxAttempts > 0 &&
            Number.isSafeInteger(windowMinutes) && windowMinutes > 0 && Number.isSafeInteger(Date.now() + windowMs)) {
          limits = { max: maxAttempts, windowMs };
        } else {
          console.warn('Invalid signup rate limit settings. Keeping the previous limits.');
        }
      }
    } catch {
      console.warn('Could not read signup rate limit settings. Keeping the previous limits.');
    }
    refreshAt = Date.now() + REFRESH_MS;
    return limits;
  }

  return () => {
    if (!pending && Date.now() >= refreshAt) {
      pending = refresh().finally(() => { pending = undefined; });
    }
    return pending ?? limits;
  };
};
