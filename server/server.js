require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const { send, handleError } = require('./utils/api');

const app = express();
const origins = (process.env.CLIENT_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim());

// CORS: only the configured frontend origins may call the API from a browser.
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (origin && origins.includes(origin)) {
    res.set({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin' });
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); next(); });
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Render/Railway proxies so rate limiting sees the real IP
app.use(express.json({ limit: '50kb' }));

app.get('/api', (req, res) => send(res, 200, 'fridgr.ai API is running.', {}));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/household', require('./routes/household'));
app.use('/api', require('./routes/resources'));

app.use('/api', (req, res) => send(res, 404, 'That endpoint does not exist.', {}));
// Errors passed to next(): malformed JSON bodies, and ApiErrors from plain middleware such as requireHousehold.
app.use((err, req, res, _next) => {
  if (err && err.type === 'entity.parse.failed') return send(res, 400, 'The request body is not valid JSON.', {});
  if (err && err.type === 'entity.too.large') return send(res, 413, 'That request is too large.', {});
  handleError(res, err);
});

module.exports = app;

if (require.main === module) {
  if ((process.env.JWT_SECRET || '').length < 16) { console.error('JWT_SECRET must be set to 16+ characters. See .env.example'); process.exit(1); }
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => app.listen(process.env.PORT || 3000, () => console.log('API listening on ' + (process.env.PORT || 3000))))
    .catch((e) => { console.error('MongoDB connection error:', e.message); process.exit(1); });
}
