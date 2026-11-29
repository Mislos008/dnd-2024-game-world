// ════════════════════════════════════════════════════════════════
// /api/campaigns – campaigns, members, invites, encounters
// /api/admin     – user management and audit log
// ════════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const { db, now, audit } = require('../db');
const V = require('../validate');
const A = require('../access');
const S = require('../security');
const campaigns = express.Router();
const admin = express.Router();

const inviteCode = () => crypto.randomBytes(9).toString('base64url').replace(/[_-]/g, 'x').toUpperCase().match(/.{1,4}/g).join('-');

campaigns.get('/', (req, res) => {
  const rows = A.isAdmin(req.user) && req.query.all
    ? db.prepare(`SELECT c.*, (SELECT role FROM campaign_members WHERE campaign_id = c.id AND user_id = ?) role FROM campaigns c ORDER BY name`).all(req.user.id)
    : db.prepare(`SELECT c.*, m.role FROM campaign_members m JOIN campaigns c ON c.id = m.campaign_id WHERE m.user_id = ? ORDER BY c.name`).all(req.user.id);
  res.json(rows.map(r => ({ id: r.id, name: r.name, description: r.description, role: r.role || null })));
});

// The admin creates a campaign; sets themselves or another user as DM
campaigns.post('/', S.requireAdmin, (req, res, next) => {
  try {
    const name = V.str(req.body.name, 'Campaign name', { min: 1, max: 80 });
    const description = req.body.description ? V.str(req.body.description, 'Description', { max: 1000 }) : '';
    const dmName = req.body.dmUsername ? V.str(req.body.dmUsername, 'DM', { pattern: V.USERNAME }) : req.user.username;
    const dm = db.prepare('SELECT id FROM users WHERE username = ?').get(dmName);
    if(!dm) return res.status(400).json({ error: 'The user chosen as DM does not exist.' });
    const t = now();
    const id = db.transaction(() => {
      const r = db.prepare('INSERT INTO campaigns (name, description, created_by, created_at) VALUES (?,?,?,?)').run(name, description, req.user.id, t);
      db.prepare('INSERT INTO campaign_members (campaign_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(r.lastInsertRowid, dm.id, 'dm', t);
      return r.lastInsertRowid;
    })();
    audit(req.user.id, 'campaign_create', `camp:${id}`, name, req.ip);
    res.status(201).json({ id });
  } catch(e){ next(e); }
});

campaigns.get('/:id', (req, res) => {
  const cid = Number(req.params.id);
  if(!A.canReadCampaign(req.user, cid)) return A.forbidden(res);
  const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(cid); if(!c) return res.status(404).json({ error: 'Not found.' });
  const members = db.prepare(`SELECT u.id, u.username, u.display_name displayName, m.role FROM campaign_members m JOIN users u ON u.id = m.user_id WHERE m.campaign_id = ? ORDER BY m.role, u.display_name`).all(cid);
  res.json({ id: c.id, name: c.name, description: c.description, members, myRole: A.memberRole(req.user.id, cid) || (A.isAdmin(req.user) ? 'admin' : null) });
});

campaigns.post('/:id/members', (req, res, next) => {
  try {
    const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const username = V.str(req.body.username, 'Username', { pattern: V.USERNAME });
    const role = req.body.role === 'dm' && A.isAdmin(req.user) ? 'dm' : 'player';
    const u = db.prepare('SELECT id FROM users WHERE username = ?').get(username); if(!u) return res.status(404).json({ error: 'User does not exist.' });
    db.prepare('INSERT OR REPLACE INTO campaign_members (campaign_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(cid, u.id, role, now());
    audit(req.user.id, 'member_add', `camp:${cid}`, `${username} (${role})`, req.ip);
    res.json({ ok: true });
  } catch(e){ next(e); }
});

campaigns.delete('/:id/members/:uid', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  db.prepare("DELETE FROM campaign_members WHERE campaign_id = ? AND user_id = ? AND role != 'dm'").run(cid, Number(req.params.uid));
  res.json({ ok: true });
});

// Campaign characters (for the DM)
campaigns.get('/:id/characters', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  res.json(db.prepare(`SELECT ch.id, ch.name, ch.summary, ch.version, ch.updated_at updatedAt, u.display_name ownerName
                       FROM characters ch JOIN users u ON u.id = ch.owner_id WHERE ch.campaign_id = ? ORDER BY ch.name`).all(cid));
});

// Invites: admin (any), DM (player into their own campaign)
campaigns.post('/:id/invites', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  const code = inviteCode(); const t = now();
  db.prepare('INSERT INTO invites (code, role, campaign_id, created_by, created_at, expires_at) VALUES (?,?,?,?,?,?)').run(code, 'user', cid, req.user.id, t, t + 7 * 86400_000);
  audit(req.user.id, 'invite_create', `camp:${cid}`, code, req.ip);
  res.status(201).json({ code, expiresAt: t + 7 * 86400_000 });
});

// Active (unused, unexpired) campaign invites – visible to the DM
campaigns.get('/:id/invites', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  res.json(db.prepare(`SELECT i.code, i.expires_at expiresAt, i.created_at createdAt, u.display_name createdBy
                       FROM invites i LEFT JOIN users u ON u.id = i.created_by
                       WHERE i.campaign_id = ? AND i.used_by IS NULL AND i.expires_at > ? ORDER BY i.created_at DESC`).all(cid, now()));
});
// Cancel an invite – DM only for their own campaign, only if unused
campaigns.delete('/:id/invites/:code', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  const inv = db.prepare('SELECT * FROM invites WHERE code = ?').get(String(req.params.code));
  if(!inv || inv.campaign_id !== cid) return res.status(404).json({ error: 'Invite does not exist.' });
  if(inv.used_by) return res.status(400).json({ error: 'The invite has already been used and cannot be cancelled.' });
  db.prepare('DELETE FROM invites WHERE code = ?').run(inv.code);
  audit(req.user.id, 'invite_delete', `camp:${cid}`, inv.code, req.ip);
  res.json({ ok: true });
});

// Campaign encounters (saved encounters and library)
campaigns.get('/:id/encounters', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  res.json(db.prepare('SELECT id, name, is_preset isPreset, updated_at updatedAt, data FROM encounters WHERE campaign_id = ? ORDER BY updated_at DESC').all(cid).map(r => ({ ...r, data: JSON.parse(r.data) })));
});
campaigns.post('/:id/encounters', (req, res, next) => {
  try {
    const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const name = V.str(req.body.name, 'Name', { min: 1, max: 80 });
    const json = V.obj(req.body.data, 'Encounter', 1_500_000);
    const r = db.prepare('INSERT INTO encounters (campaign_id, name, data, is_preset, updated_at) VALUES (?,?,?,?,?)').run(cid, name, json, req.body.isPreset ? 1 : 0, now());
    res.status(201).json({ id: r.lastInsertRowid });
  } catch(e){ next(e); }
});
// The DM's active encounter (one per campaign) – saved continuously
campaigns.put('/:id/encounters/active', (req, res, next) => {
  try {
    const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const json = V.obj(req.body.data, 'Encounter', 1_500_000);
    const ex = db.prepare("SELECT id FROM encounters WHERE campaign_id = ? AND is_preset = 0 AND name = '__active__'").get(cid);
    if(ex) db.prepare('UPDATE encounters SET data = ?, updated_at = ? WHERE id = ?').run(json, now(), ex.id);
    else db.prepare("INSERT INTO encounters (campaign_id, name, data, is_preset, updated_at) VALUES (?, '__active__', ?, 0, ?)").run(cid, json, now());
    res.json({ ok: true });
  } catch(e){ next(e); }
});
campaigns.put('/:id/encounters/:eid', (req, res, next) => {
  try {
    const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const e = db.prepare('SELECT id FROM encounters WHERE id = ? AND campaign_id = ?').get(Number(req.params.eid), cid);
    if(!e) return res.status(404).json({ error: 'Not found.' });
    const name = V.str(req.body.name, 'Name', { min: 1, max: 80 });
    const json = V.obj(req.body.data, 'Encounter', 1_500_000);
    db.prepare('UPDATE encounters SET name = ?, data = ?, updated_at = ? WHERE id = ?').run(name, json, now(), e.id);
    res.json({ ok: true });
  } catch(e){ next(e); }
});
campaigns.delete('/:id/encounters/:eid', (req, res) => {
  const cid = Number(req.params.id); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  db.prepare('DELETE FROM encounters WHERE id = ? AND campaign_id = ?').run(Number(req.params.eid), cid);
  res.json({ ok: true });
});

// ── Admin ───────────────────────────────────────────────────────
admin.use(S.requireAdmin);
admin.get('/users', (req, res) => {
  res.json(db.prepare('SELECT id, username, display_name displayName, role, disabled, created_at createdAt, last_login lastLogin FROM users ORDER BY username').all());
});
admin.patch('/users/:id', (req, res, next) => {
  try {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id)); if(!u) return res.status(404).json({ error: 'Not found.' });
    if(u.id === req.user.id && (req.body.disabled || req.body.role === 'user')) return res.status(400).json({ error: 'You cannot block yourself or remove your own admin role.' });
    if(req.body.disabled !== undefined){ db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(req.body.disabled ? 1 : 0, u.id); if(req.body.disabled) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id); }
    if(req.body.role && ['admin', 'user'].includes(req.body.role)) db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, u.id);
    let tempPassword = null;
    if(req.body.resetPassword){ tempPassword = crypto.randomBytes(9).toString('base64url') + '7'; db.prepare('UPDATE users SET pass_hash = ?, failed_logins = 0, locked_until = NULL, must_change_pw = 1 WHERE id = ?').run(S.hashPassword(tempPassword), u.id); db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id); }
    audit(req.user.id, 'admin_user_update', `user:${u.id}`, JSON.stringify({ disabled: req.body.disabled, role: req.body.role, reset: !!req.body.resetPassword }), req.ip);
    res.json({ ok: true, tempPassword });
  } catch(e){ next(e); }
});
admin.post('/invites', (req, res) => {
  const code = inviteCode(); const t = now(); const role = req.body.role === 'admin' ? 'admin' : 'user';
  const cid = req.body.campaignId ? Number(req.body.campaignId) : null;
  db.prepare('INSERT INTO invites (code, role, campaign_id, created_by, created_at, expires_at) VALUES (?,?,?,?,?,?)').run(code, role, cid, req.user.id, t, t + 7 * 86400_000);
  audit(req.user.id, 'invite_create', cid ? `camp:${cid}` : null, code, req.ip);
  res.status(201).json({ code, expiresAt: t + 7 * 86400_000 });
});
admin.get('/invites', (req, res) => {
  res.json(db.prepare(`SELECT i.code, i.role, i.campaign_id campaignId, i.expires_at expiresAt, i.used_at usedAt, u.username usedBy
                       FROM invites i LEFT JOIN users u ON u.id = i.used_by ORDER BY i.created_at DESC LIMIT 100`).all());
});
admin.delete('/invites/:code', (req, res) => {
  const inv = db.prepare('SELECT * FROM invites WHERE code = ?').get(String(req.params.code));
  if(!inv) return res.status(404).json({ error: 'Invite does not exist.' });
  if(inv.used_by) return res.status(400).json({ error: 'The invite has already been used and cannot be cancelled.' });
  db.prepare('DELETE FROM invites WHERE code = ?').run(inv.code);
  audit(req.user.id, 'invite_delete', inv.campaign_id ? `camp:${inv.campaign_id}` : null, inv.code, req.ip);
  res.json({ ok: true });
});
admin.get('/stats', (req, res) => {
  const fs = require('fs'); const config = require('../config');
  const n = q => db.prepare(q).get().n;
  let dbSize = 0; try { dbSize = fs.statSync(config.dbPath).size + (fs.existsSync(config.dbPath + '-wal') ? fs.statSync(config.dbPath + '-wal').size : 0); } catch(e){}
  res.json({
    users: n('SELECT COUNT(*) n FROM users'), activeUsers30d: db.prepare('SELECT COUNT(*) n FROM users WHERE last_login > ?').get(now() - 30 * 86400_000).n,
    campaigns: n('SELECT COUNT(*) n FROM campaigns'), characters: n('SELECT COUNT(*) n FROM characters'),
    content: db.prepare('SELECT CASE WHEN campaign_id IS NULL THEN \'base\' ELSE \'campaigns\' END k, COUNT(*) n FROM content GROUP BY k').all(),
    images: n('SELECT COUNT(*) n FROM images'), imagesBytes: n('SELECT IFNULL(SUM(size),0) n FROM images'),
    notes: n('SELECT COUNT(*) n FROM notes'), sessions: db.prepare('SELECT COUNT(*) n FROM sessions WHERE expires_at > ?').get(now()).n, dbBytes: dbSize
  });
});
// Unused images: not referenced in content, encounters or characters. ?apply=1 deletes them.
admin.post('/images/cleanup', (req, res) => {
  const ids = db.prepare('SELECT id, size FROM images').all();
  const used = new Set();
  const scan = sql => { for(const r of db.prepare(sql).iterate()){ const m = String(r.data).match(/\/api\/images\/(\d+)/g); if(m) m.forEach(x => used.add(Number(x.split('/').pop()))); } };
  scan('SELECT data FROM content'); scan('SELECT data FROM encounters'); scan('SELECT data FROM characters');
  const unused = ids.filter(i => !used.has(i.id));
  if(req.query.apply === '1'){ const del = db.prepare('DELETE FROM images WHERE id = ?'); db.transaction(() => unused.forEach(i => del.run(i.id)))(); audit(req.user.id, 'images_cleanup', null, `${unused.length} images`, req.ip); }
  res.json({ unused: unused.length, bytes: unused.reduce((s, i) => s + i.size, 0), applied: req.query.apply === '1' });
});
admin.get('/audit', (req, res) => {
  res.json(db.prepare(`SELECT a.*, u.username FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.at DESC LIMIT 300`).all());
});

module.exports = { campaigns, admin };
