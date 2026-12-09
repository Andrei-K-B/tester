const { ApiError, str } = require('./api');
const { TIMES } = require('../models');

function dateOnly(v, field = 'Expiration date') {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ApiError(400, `${field} must look like YYYY-MM-DD.`);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new ApiError(400, `${field} is not a real date.`);
  return v;
}

function price(v, field = 'Price') {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new ApiError(400, `${field} must be a positive number.`);
  if (v > 100000) throw new ApiError(400, `That ${field.toLowerCase()} looks too high.`);
  return Math.round(v * 100) / 100;
}

/** A required amount of money: at least one cent. */
function amount(v, field = 'Amount') {
  const n = price(v, field);
  if (n === null || n < 0.01) throw new ApiError(400, `${field} must be at least $0.01.`);
  return n;
}

function pickList(v, allowed, field) {
  if (!Array.isArray(v) || v.length === 0) throw new ApiError(400, `Pick at least one ${field}.`);
  const bad = v.find((x) => !allowed.includes(x));
  if (bad !== undefined) throw new ApiError(400, `"${bad}" is not a valid ${field}.`);
  return [...new Set(v)];
}

/** One or more calendar days (YYYY-MM-DD), de-duplicated and sorted. */
function dates(v) {
  if (!Array.isArray(v) || v.length === 0) throw new ApiError(400, 'Pick at least one day.');
  if (v.length > 31) throw new ApiError(400, 'A meal can be planned for at most 31 days at once.');
  return [...new Set(v.map((d) => dateOnly(d, 'Day')))].filter(Boolean).sort();
}

function ingredients(v) {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new ApiError(400, 'Ingredients must be a list.');
  if (v.length > 50) throw new ApiError(400, 'A meal can have at most 50 ingredients.');
  return [...new Set(v.map((i) => str(i, 'Ingredient', { max: 60 })))];
}

/** Optional true/false flag; anything other than a boolean is rejected. */
function flag(v, field) {
  if (v === undefined || v === null) return false;
  if (typeof v !== 'boolean') throw new ApiError(400, `${field} must be true or false.`);
  return v;
}

module.exports = {
  dateOnly, price, amount, dates, ingredients, flag,
  times: (v) => pickList(v, TIMES, 'meal time'),
};
