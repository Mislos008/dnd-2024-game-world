// ════════════════════════════════════════════════════════════════
// SECURITY: passwords, sessions, CSRF, request limits, headers
// ════════════════════════════════════════════════════════════════
const crypto = require('crypto');
const { db, now } = require('./db');
const config = require('./config');

// ── Passwords: scrypt (built into Node.js, brute-force resistant) ──
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
function hashPassword(pw){
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(pw, stored){
  try {
    const [alg, N, r, p, saltB64, hashB64] = String(stored).split('$');
    if(alg !== 'scrypt') return false;
    const expected = Buffer.from(hashB64, 'base64');
    const got = crypto.scryptSync(pw, Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(expected, got);      // constant-time comparison
  } catch(e){ return false; }
}
// For a non-existent user we still compute a hash – an attacker can't tell whether the username exists.
const DUMMY_HASH = hashPassword(crypto.randomBytes(12).toString('hex'));

function passwordProblem(pw){
  if(typeof pw !== 'string' || pw.length < 10) return 'Password must be at least 10 characters long.';
  if(pw.length > 200) return 'Password is too long.';
  if(!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password must contain both letters and digits.';
  return null;
}

// ── Session v HttpOnly cookie ───────────────────────────────────
const COOKIE = config.production ? '__Host-sid' : 'sid';   // __Host- = HTTPS only, this domain only
function createSession(userId, req){
  const id = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  const t = now();
  db.prepare('INSERT INTO sessions (id, user_id, csrf, created_at, expires_at, ip, user_agent) VALUES (?,?,?,?,?,?,?)')
    .run(id, userId, csrf, t, t + config.sessionDays * 86400_000, req.ip, String(req.get('user-agent') || '').slice(0, 200));
  return { id, csrf };
}
function cookieHeader(value, maxAgeSec){
  // Lax (not Strict): when the installed app is opened from a phone's home screen, the browser does not send
  // a Strict cookie and the user would appear "logged out". Data changes are still protected by the CSRF token + Origin check.
  const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if(config.production) parts.push('Secure');
  return parts.join('; ');
}
function setSessionCookie(res, sid){ res.setHeader('Set-Cookie', cookieHeader(sid, config.sessionDays * 86400)); }
function clearSessionCookie(res){ res.setHeader('Set-Cookie', cookieHeader('', 0)); }
function readCookie(req, name){
  const raw = req.headers.cookie || '';
  for(const part of raw.split(';')){ const [k, ...v] = part.trim().split('='); if(k === name) return decodeURIComponent(v.join('=')); }
  return null;
}

// Middleware: loads the user from the session (if any)
function loadSession(req, res, next){
  const sid = readCookie(req, COOKIE);
  if(sid && /^[a-f0-9]{64}$/.test(sid)){
    const row = db.prepare(`SELECT s.id sid, s.csrf, s.expires_at, u.id, u.username, u.display_name, u.role, u.disabled, u.last_login, u.must_change_pw
                            FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`).get(sid);
    const t = now();
    if(row && row.expires_at > t && !row.disabled){
      req.user = { id: row.id, username: row.username, displayName: row.display_name, role: row.role, mustChangePassword: !!row.must_change_pw };
      req.session = { id: row.sid, csrf: row.csrf };
      if(!row.last_login || t - row.last_login > 60_000){
        db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(t, row.id);
      }
    } else if(row){
      db.prepare('DELETE FROM sessions WHERE id = ?').run(sid);
    }
  }
  next();
}
function requireAuth(req, res, next){
  if(!req.user) return res.status(401).json({ error: 'You are not logged in.' });
  next();
}
function requireAdmin(req, res, next){
  if(!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only.' });
  next();
}
// Accounts with a pending forced password change (default admin/admin, admin reset) may only
// read /auth/me, change the password and log out
const PW_FREE = new Set(['/auth/me', '/auth/password', '/auth/logout', '/auth/login', '/health']);
function passwordChangeGate(req, res, next){
  if(req.user && req.user.mustChangePassword && !PW_FREE.has(req.path))
    return res.status(403).json({ error: 'Please change your password first.', mustChangePassword: true });
  next();
}
// CSRF: every change (POST/PUT/PATCH/DELETE) must carry an X-CSRF-Token header matching the session
function csrfCheck(req, res, next){
  if(['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  if(!req.session) return next();   // anonymous requests (login, registration) are protected by SameSite + Origin
  // login and registration create a new session – they must not fail just because the browser still has an old one
  if(req.method === 'POST' && (req.path === '/auth/login' || req.path === '/auth/register')) return next();
  const t = req.get('x-csrf-token') || '';
  const a = Buffer.from(t), b = Buffer.from(req.session.csrf);
  if(a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).json({ error: 'Invalid CSRF token – please reload the page.' });
  next();
}
// Request origin (Origin) check for changes
function originCheck(req, res, next){
  if(['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if(origin){
    const host = req.get('x-forwarded-host') || req.get('host');
    try { if(new URL(origin).host !== host) return res.status(403).json({ error: 'Request origin not allowed.' }); } catch(e){ return res.status(403).json({ error: 'Invalid origin.' }); }
  }
  next();
}

// ── Request rate limiting (simple, in memory) ──────────────────
const buckets = new Map();
let limiterSeq = 0;
function rateLimit({ windowMs, max, key = req => req.ip, message = 'Too many requests, please try again later.' }){
  const id = ++limiterSeq;                       // each limiter has its own counters
  return (req, res, next) => {
    const k = id + ':' + key(req); const t = now();
    let b = buckets.get(k);
    if(!b || b.reset < t){ b = { count: 0, reset: t + windowMs }; buckets.set(k, b); }
    b.count++;
    if(b.count > max){ res.setHeader('Retry-After', Math.ceil((b.reset - t) / 1000)); return res.status(429).json({ error: message }); }
    next();
  };
}
setInterval(() => { const t = now(); for(const [k, b] of buckets) if(b.reset < t) buckets.delete(k); }, 60_000).unref();
setInterval(() => { db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now()); }, 3600_000).unref();

// ── Security headers ────────────────────────────────────────────
function securityHeaders(req, res, next){
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  // The sheet uses inline scripts and CDNs (PeerJS, fonts) – so the CSP allows only these sources.
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"
  ].join('; '));
  next();
}

module.exports = { hashPassword, verifyPassword, DUMMY_HASH, passwordProblem, createSession, setSessionCookie, clearSessionCookie,
  loadSession, requireAuth, requireAdmin, passwordChangeGate, csrfCheck, originCheck, rateLimit, securityHeaders, COOKIE };
