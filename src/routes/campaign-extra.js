// ════════════════════════════════════════════════════════════════
// Campaign log, shared party inventory, campaign export and import
// ════════════════════════════════════════════════════════════════
const express = require('express');
const { db, now, audit } = require('../db');
const V = require('../validate');
const A = require('../access');
const router = express.Router({ mergeParams: true });
const cidOf = req => Number(req.params.id);

// ── Log ──────────────────────────────────────────────────────────
router.get('/:id/notes', (req, res) => {
  const cid = cidOf(req); if(!A.canReadCampaign(req.user, cid)) return A.forbidden(res);
  const dm = A.isDM(req.user, cid);
  const rows = db.prepare(`SELECT n.*, u.display_name author FROM notes n LEFT JOIN users u ON u.id = n.author_id
                           WHERE n.campaign_id = ? ${dm ? '' : 'AND n.shared = 1'} ORDER BY n.updated_at DESC LIMIT 300`).all(cid);
  res.json(rows.map(r => ({ id: r.id, title: r.title, body: r.body, shared: !!r.shared, author: r.author, createdAt: r.created_at, updatedAt: r.updated_at })));
});
router.post('/:id/notes', (req, res, next) => {
  try {
    const cid = cidOf(req); if(!A.isDM(req.user, cid)) return A.forbidden(res, 'Only the DM writes log entries.');
    const title = V.str(req.body.title, 'Title', { min: 1, max: 120 }); const body = V.str(req.body.body || '', 'Text', { max: 20000 });
    const t = now(); const r = db.prepare('INSERT INTO notes (campaign_id, author_id, title, body, shared, created_at, updated_at) VALUES (?,?,?,?,?,?,?)').run(cid, req.user.id, title, body, req.body.shared ? 1 : 0, t, t);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch(e){ next(e); }
});
router.put('/:id/notes/:nid', (req, res, next) => {
  try {
    const cid = cidOf(req); if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const title = V.str(req.body.title, 'Title', { min: 1, max: 120 }); const body = V.str(req.body.body || '', 'Text', { max: 20000 });
    const r = db.prepare('UPDATE notes SET title = ?, body = ?, shared = ?, updated_at = ? WHERE id = ? AND campaign_id = ?').run(title, body, req.body.shared ? 1 : 0, now(), Number(req.params.nid), cid);
    if(!r.changes) return res.status(404).json({ error: 'Not found.' });
    res.json({ ok: true });
  } catch(e){ next(e); }
});
router.delete('/:id/notes/:nid', (req, res) => {
  const cid = cidOf(req); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  db.prepare('DELETE FROM notes WHERE id = ? AND campaign_id = ?').run(Number(req.params.nid), cid); res.json({ ok: true });
});

// ── Shared party inventory (all members can see and change it) ───
router.get('/:id/party', (req, res) => {
  const cid = cidOf(req); if(!A.canReadCampaign(req.user, cid)) return A.forbidden(res);
  res.json(db.prepare(`SELECT p.id, p.name, p.qty, p.note, p.updated_at updatedAt, u.display_name addedBy FROM party_items p LEFT JOIN users u ON u.id = p.added_by
                       WHERE p.campaign_id = ? ORDER BY p.name`).all(cid));
});
router.post('/:id/party', (req, res, next) => {
  try {
    const cid = cidOf(req); if(!A.canReadCampaign(req.user, cid)) return A.forbidden(res);
    if(db.prepare('SELECT COUNT(*) n FROM party_items WHERE campaign_id = ?').get(cid).n >= 500) return res.status(400).json({ error: 'The inventory is full.' });
    const name = V.str(req.body.name, 'Item', { min: 1, max: 120 }); const qty = V.int(req.body.qty ?? 1, 'Quantity', { min: 1, max: 100000 });
    const note = V.str(req.body.note || '', 'Note', { max: 300 });
    const ex = db.prepare('SELECT id FROM party_items WHERE campaign_id = ? AND name = ? AND note = ?').get(cid, name, note);
    if(ex) db.prepare('UPDATE party_items SET qty = qty + ?, updated_at = ?, added_by = ? WHERE id = ?').run(qty, now(), req.user.id, ex.id);
    else db.prepare('INSERT INTO party_items (campaign_id, name, qty, note, added_by, updated_at) VALUES (?,?,?,?,?,?)').run(cid, name, qty, note, req.user.id, now());
    audit(req.user.id, 'party_add', `camp:${cid}`, `${qty}× ${name}`, req.ip);
    res.status(201).json({ ok: true });
  } catch(e){ next(e); }
});
router.patch('/:id/party/:pid', (req, res, next) => {
  try {
    const cid = cidOf(req); if(!A.canReadCampaign(req.user, cid)) return A.forbidden(res);
    const it = db.prepare('SELECT * FROM party_items WHERE id = ? AND campaign_id = ?').get(Number(req.params.pid), cid); if(!it) return res.status(404).json({ error: 'Not found.' });
    const qty = V.int(req.body.qty, 'Quantity', { min: 0, max: 100000 });
    if(qty === 0) db.prepare('DELETE FROM party_items WHERE id = ?').run(it.id);
    else db.prepare('UPDATE party_items SET qty = ?, updated_at = ?, added_by = ? WHERE id = ?').run(qty, now(), req.user.id, it.id);
    audit(req.user.id, 'party_change', `camp:${cid}`, `${it.name}: ${it.qty} → ${qty}`, req.ip);
    res.json({ ok: true });
  } catch(e){ next(e); }
});

// ── Campaign export and import (content, images, encounters, log, inventory) ──
router.get('/:id/export', (req, res) => {
  const cid = cidOf(req); if(!A.isDM(req.user, cid)) return A.forbidden(res);
  const c = db.prepare('SELECT name, description FROM campaigns WHERE id = ?').get(cid); if(!c) return res.status(404).json({ error: 'Not found.' });
  const content = db.prepare('SELECT type, key, name, data, source, hidden FROM content WHERE campaign_id = ?').all(cid).map(r => ({ ...r, data: JSON.parse(r.data) }));
  const encounters = db.prepare('SELECT name, data, is_preset isPreset FROM encounters WHERE campaign_id = ?').all(cid).map(r => ({ ...r, data: JSON.parse(r.data) }));
  const notes = db.prepare('SELECT title, body, shared, created_at createdAt FROM notes WHERE campaign_id = ?').all(cid);
  const party = db.prepare('SELECT name, qty, note FROM party_items WHERE campaign_id = ?').all(cid);
  const images = db.prepare('SELECT id, mime, bytes FROM images WHERE campaign_id = ?').all(cid).map(i => ({ id: i.id, mime: i.mime, data: i.bytes.toString('base64') }));
  audit(req.user.id, 'campaign_export', `camp:${cid}`, null, req.ip);
  res.setHeader('Content-Disposition', `attachment; filename="campaign-${cid}.json"`);
  res.json({ format: 'dnd-campaign', version: 1, exportedAt: now(), campaign: c, content, encounters, notes, party, images });
});
router.post('/:id/import', express.json({ limit: '30mb' }), (req, res, next) => {
  try {
    const cid = cidOf(req); if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const d = req.body; if(!d || d.format !== 'dnd-campaign') return res.status(400).json({ error: 'This is not a campaign export.' });
    const t = now(); const map = {}; const stats = { content: 0, encounters: 0, notes: 0, party: 0, images: 0 };
    const remap = v => JSON.parse(JSON.stringify(v).replace(/\/api\/images\/(\d+)/g, (m, id) => map[id] ? `/api/images/${map[id]}` : ''));
    db.transaction(() => {
      for(const im of (Array.isArray(d.images) ? d.images.slice(0, 1500) : [])){
        if(!['image/jpeg','image/png','image/webp'].includes(im.mime) || typeof im.data !== 'string') continue;
        const buf = Buffer.from(im.data, 'base64'); if(!buf.length || buf.length > 400 * 1024) continue;
        const r = db.prepare('INSERT INTO images (campaign_id, uploaded_by, mime, bytes, size, created_at) VALUES (?,?,?,?,?,?)').run(cid, req.user.id, im.mime, buf, buf.length, t);
        map[im.id] = r.lastInsertRowid; stats.images++;
      }
      for(const c of (Array.isArray(d.content) ? d.content.slice(0, 3000) : [])){
        if(!V.CONTENT_TYPES[c.type] || typeof c.key !== 'string' || !V.KEY.test(c.key) || typeof c.name !== 'string') continue;
        const json = JSON.stringify(remap(c.data || {})); if(json.length > 200_000) continue;
        const ex = db.prepare('SELECT id FROM content WHERE campaign_id = ? AND type = ? AND key = ?').get(cid, c.type, c.key);
        if(ex) db.prepare('UPDATE content SET name = ?, data = ?, hidden = ?, updated_at = ? WHERE id = ?').run(c.name.slice(0, 120), json, c.hidden ? 1 : 0, t, ex.id);
        else db.prepare('INSERT INTO content (campaign_id, type, key, name, data, source, hidden, created_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(cid, c.type, c.key, c.name.slice(0, 120), json, c.source === 'override' ? 'override' : 'homebrew', c.hidden ? 1 : 0, req.user.id, t);
        stats.content++;
      }
      for(const e of (Array.isArray(d.encounters) ? d.encounters.slice(0, 300) : [])){
        if(typeof e.name !== 'string') continue; const json = JSON.stringify(remap(e.data || {})); if(json.length > 1_500_000) continue;
        if(e.name === '__active__') db.prepare("DELETE FROM encounters WHERE campaign_id = ? AND name = '__active__'").run(cid);
        db.prepare('INSERT INTO encounters (campaign_id, name, data, is_preset, updated_at) VALUES (?,?,?,?,?)').run(cid, e.name.slice(0, 80), json, e.isPreset ? 1 : 0, t); stats.encounters++;
      }
      for(const n of (Array.isArray(d.notes) ? d.notes.slice(0, 1000) : [])){
        if(typeof n.title !== 'string') continue;
        db.prepare('INSERT INTO notes (campaign_id, author_id, title, body, shared, created_at, updated_at) VALUES (?,?,?,?,?,?,?)').run(cid, req.user.id, n.title.slice(0, 120), String(n.body || '').slice(0, 20000), n.shared ? 1 : 0, Number(n.createdAt) || t, t); stats.notes++;
      }
      for(const p of (Array.isArray(d.party) ? d.party.slice(0, 500) : [])){
        if(typeof p.name !== 'string') continue;
        db.prepare('INSERT INTO party_items (campaign_id, name, qty, note, added_by, updated_at) VALUES (?,?,?,?,?,?)').run(cid, p.name.slice(0, 120), Math.max(1, Math.min(100000, parseInt(p.qty) || 1)), String(p.note || '').slice(0, 300), req.user.id, t); stats.party++;
      }
    })();
    audit(req.user.id, 'campaign_import', `camp:${cid}`, JSON.stringify(stats), req.ip);
    res.json({ ok: true, stats });
  } catch(e){ next(e); }
});

module.exports = router;
