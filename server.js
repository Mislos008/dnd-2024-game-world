// ════════════════════════════════════════════════════════════════
// D&D 2024 – server (Express). Start: node server.js
// Reachable from outside only through nginx (reverse proxy) – it listens on 127.0.0.1 itself.
// ════════════════════════════════════════════════════════════════
const path = require('path');
const express = require('express');
const config = require('./src/config');
const { db } = require('./src/db');
const S = require('./src/security');

// First start (no users yet): create the default administrator admin / admin.
// The password must be changed at the first login – until then the account can do nothing else.
if(db.prepare('SELECT COUNT(*) n FROM users').get().n === 0){
  db.prepare("INSERT INTO users (username, display_name, pass_hash, role, created_at, must_change_pw) VALUES ('admin', 'Admin', ?, 'admin', ?, 1)")
    .run(S.hashPassword('admin'), Date.now());
  console.log('[setup] created the default administrator "admin" with password "admin" – change it at the first login');
}
const { ValidationError } = require('./src/validate');

const app = express();
app.disable('x-powered-by');
if(config.trustProxy) app.set('trust proxy', 'loopback');   // real client IP from nginx

app.use(S.securityHeaders);
app.use((req, res, next) => /^\/api\/campaigns\/\d+\/import$/.test(req.path) ? next() : express.json({ limit: config.limits.jsonBody })(req, res, next));
app.use(S.loadSession);
app.use('/api', S.originCheck, S.csrfCheck, S.rateLimit({ windowMs: 60_000, max: 300 }), S.passwordChangeGate);

// ── API ─────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/content', S.requireAuth, require('./src/routes/content'));
app.use('/api/images', S.requireAuth, require('./src/routes/images'));
app.use('/api/characters', S.requireAuth, S.rateLimit({ windowMs: 60_000, max: 120, key: req => 'ch:' + (req.user ? req.user.id : req.ip) }), require('./src/routes/characters'));
const { campaigns, admin } = require('./src/routes/campaigns');
app.use('/api/campaigns', S.requireAuth, require('./src/routes/campaign-extra'));
app.use('/api/campaigns', S.requireAuth, campaigns);
app.use('/api/admin', S.requireAuth, admin);
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API endpoint.' }));

// ── Rulebooks (PDF) – SRD for everyone, paid books only DM / admin, checked in routes/books.js ──
app.use('/books', S.requireAuth, require('./src/routes/books'));

// ── Pages ────────────────────────────────────────────────────────
// Public: only login, registration and styles
app.use('/', express.static(path.join(__dirname, 'public'), { index: false, maxAge: '1h' }));
// Protected: the whole app (lobby, sheet, editor) only after login
app.use('/app', (req, res, next) => {
  if(!req.user) return res.redirect(302, '/login.html?next=' + encodeURIComponent(req.originalUrl));
  res.setHeader('Cache-Control', 'no-store');
  next();
}, express.static(path.join(__dirname, 'app'), { index: 'lobby.html' }));
app.get('/', (req, res) => res.redirect(302, req.user ? '/app/' : '/login.html'));

// ── Errors ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if(err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if(err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  if(err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Server error.' });
});

if(require.main === module){
  const server = app.listen(config.port, config.host, () => console.log(`[server] running on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'})`));
  require('./src/realtime').attach(server);          // WebSocket /ws – live connection during play
  const shutdown = () => { db.close(); process.exit(0); };
  process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
}
module.exports = app;
