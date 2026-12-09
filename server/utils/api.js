const mongoose = require('mongoose');

const isValidId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const send = (res, status, message, data) => res.status(status).json({ message, data });

// Wraps async handlers and middleware so any thrown error reaches handleError. `next` must be passed
// through, or middleware such as requireAuth can never hand off to the route.
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((err) => handleError(res, err));

function handleError(res, err) {
  if (err instanceof ApiError) return send(res, err.status, err.message, {});
  if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) {
    return send(res, 400, 'Some of the information you sent is missing or invalid.', {});
  }
  if (err && err.code === 11000) return send(res, 400, 'That value is already in use.', {});
  console.error(err); // log internally, never leak Mongo details to the client
  return send(res, 500, 'Something went wrong on our end. Please try again.', {});
}

const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

function str(v, field, { max = 120, required = true } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw new ApiError(400, `${field} is required.`);
    return '';
  }
  if (typeof v !== 'string') throw new ApiError(400, `${field} must be text.`);
  const t = v.trim();
  if (required && !t) throw new ApiError(400, `${field} is required.`);
  if (t.length > max) throw new ApiError(400, `${field} must be ${max} characters or fewer.`);
  return t;
}

function id(v, label) {
  if (!isValidId(v)) throw new ApiError(404, `${label} not found.`);
  return v;
}

module.exports = { isValidId, ApiError, send, wrap, handleError, bodyOf, str, id };
