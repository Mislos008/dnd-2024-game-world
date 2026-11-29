// ════════════════════════════════════════════════════════════════
// /api/auth – log in, log out, registration by invite
// ════════════════════════════════════════════════════════════════
const express = require('express');
const { db, now, audit } = require('../db');
const S = require('../security');
const V = require('../validate');
const router = express.Router();

const loginLimiter = S.rateLimit({ windowMs: 15 * 60_000, max: 20, message: 'Too many login attempts. Try again in 15 minutes.' });
const LOCK_AFTER = 5, LOCK_MS = 15 * 60_000;

router.post('/login', loginLimiter, (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const u = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  const t = now();
  if(u && u.locked_until && u.locked_until > t){
    audit(u.id, 'login_locked', null, null, req.ip);
    return res.status(429).json({ error: 'This account is temporarily locked after several failed attempts. Try again shortly.' });
  }
  const ok = S.verifyPassword(password, u ? u.pass_hash : S.DUMMY_HASH) && u && !u.disabled;
  if(!ok){
    if(u){
      const f = u.failed_logins + 1;
      db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(f >= LOCK_AFTER ? 0 : f, f >= LOCK_AFTER ? t + LOCK_MS : null, u.id);
      audit(u.id, 'login_fail', null, null, req.ip);
    }
    return res.status(401).json({ error: 'Wrong username or password.' });   // same message – doesn't reveal whether the username exists
  }
  db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login = ? WHERE id = ?').run(t, u.id);
  if(req.session) db.prepare('DELETE FROM sessions WHERE id = ?').run(req.session.id);   // old session from this browser
  const s = S.createSession(u.id, req);
  S.setSessionCookie(res, s.id);
  audit(u.id, 'login', null, null, req.ip);
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  if(req.session) db.prepare('DELETE FROM sessions WHERE id = ?').run(req.session.id);
  S.clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', S.requireAuth, (req, res) => {
  db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(now(), req.user.id);
  const campaigns = db.prepare(`SELECT c.id, c.name, m.role FROM campaign_members m JOIN campaigns c ON c.id = m.campaign_id
                                WHERE m.user_id = ? ORDER BY c.name`).all(req.user.id);
  res.json({ user: req.user, csrf: req.session.csrf, campaigns });
});

// Registration only with a valid invite
router.post('/register', S.rateLimit({ windowMs: 60 * 60_000, max: 10 }), (req, res, next) => {
  try {
    const code = V.str(req.body.code, 'Invite', { min: 8, max: 64, pattern: /^[A-Za-z0-9-]+$/ });
    const username = V.str(req.body.username, 'Username', { pattern: V.USERNAME });
    const displayName = V.str(req.body.displayName || username, 'Display name', { min: 1, max: 40 });
    const pwProblem = S.passwordProblem(req.body.password); if(pwProblem) return res.status(400).json({ error: pwProblem });
    const t = now();
    const result = db.transaction(() => {
      const inv = db.prepare('SELECT * FROM invites WHERE code = ?').get(code);
      if(!inv || inv.used_by || inv.expires_at < t) return { error: 'The invite is invalid or has already been used.' };
      if(db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) return { error: 'This username is already taken.' };
      const r = db.prepare('INSERT INTO users (username, display_name, pass_hash, role, created_at) VALUES (?,?,?,?,?)')
        .run(username, displayName, S.hashPassword(req.body.password), inv.role === 'admin' ? 'admin' : 'user', t);
      db.prepare('UPDATE invites SET used_by = ?, used_at = ? WHERE code = ?').run(r.lastInsertRowid, t, code);
      if(inv.campaign_id) db.prepare('INSERT OR IGNORE INTO campaign_members (campaign_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(inv.campaign_id, r.lastInsertRowid, 'player', t);
      return { id: r.lastInsertRowid };
    })();
    if(result.error) return res.status(400).json({ error: result.error });
    audit(result.id, 'register', code, username, req.ip);
    res.json({ ok: true });
  } catch(e){ next(e); }
});

router.post('/password', S.requireAuth, (req, res) => {
  const u = db.prepare('SELECT pass_hash FROM users WHERE id = ?').get(req.user.id);
  if(!S.verifyPassword(String(req.body.oldPassword || ''), u.pass_hash)) return res.status(400).json({ error: 'The current password is incorrect.' });
  const p = S.passwordProblem(req.body.newPassword); if(p) return res.status(400).json({ error: p });
  if(req.body.newPassword === req.body.oldPassword) return res.status(400).json({ error: 'The new password must be different from the current one.' });
  db.prepare('UPDATE users SET pass_hash = ?, must_change_pw = 0 WHERE id = ?').run(S.hashPassword(req.body.newPassword), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user.id, req.session.id);   // log out other devices
  audit(req.user.id, 'password_change', null, null, req.ip);
  res.json({ ok: true });
});

module.exports = router;
