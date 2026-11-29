// ════════════════════════════════════════════════════════════════
// /api/characters – player characters
//  • a player sees and changes only their own characters; the campaign DM can see and edit them
//  • "version" protects against overwrites when a character is open on two devices
// ════════════════════════════════════════════════════════════════
const express = require('express');
const { db, now, audit } = require('../db');
const V = require('../validate');
const A = require('../access');
const config = require('../config');
const router = express.Router();

const listOut = r => ({ id: r.id, name: r.name, summary: r.summary, campaignId: r.campaign_id, campaignName: r.campaign_name || null,
  ownerId: r.owner_id, ownerName: r.owner_name || null, version: r.version, updatedAt: r.updated_at });

function summarize(data){
  try { const f = data.fields || {}; return [f.classLevel, f.species].filter(Boolean).join(' · ').slice(0, 120); } catch(e){ return ''; }
}

router.get('/', (req, res) => {
  const rows = db.prepare(`SELECT ch.*, c.name campaign_name FROM characters ch LEFT JOIN campaigns c ON c.id = ch.campaign_id
                           WHERE ch.owner_id = ? ORDER BY ch.updated_at DESC`).all(req.user.id);
  res.json(rows.map(listOut));
});

router.post('/', (req, res, next) => {
  try {
    const name = V.str(req.body.name, 'Character name', { min: 1, max: 60 });
    const cid = V.optInt(req.body.campaignId, 'campaignId', { min: 1 });
    if(cid && !A.canReadCampaign(req.user, cid)) return A.forbidden(res, 'You are not a member of this campaign.');
    if(db.prepare('SELECT COUNT(*) n FROM characters WHERE owner_id = ?').get(req.user.id).n >= config.limits.charactersPerUser) return res.status(400).json({ error: 'You have reached the maximum number of characters.' });
    const data = req.body.data && typeof req.body.data === 'object' ? req.body.data : {};
    const json = V.obj(data, 'Character data', config.limits.characterBytes);
    const t = now();
    const r = db.prepare('INSERT INTO characters (owner_id, campaign_id, name, summary, data, version, created_at, updated_at) VALUES (?,?,?,?,?,1,?,?)')
      .run(req.user.id, cid, name, summarize(data), json, t, t);
    audit(req.user.id, 'character_create', `char:${r.lastInsertRowid}`, name, req.ip);
    res.status(201).json({ id: r.lastInsertRowid, version: 1 });
  } catch(e){ next(e); }
});

router.get('/:id', (req, res) => {
  const ch = db.prepare('SELECT * FROM characters WHERE id = ?').get(Number(req.params.id));
  const acc = A.characterAccess(req.user, ch);
  if(!acc.read) return res.status(404).json({ error: 'Character does not exist or you do not have access to it.' });
  res.json({ ...listOut(ch), data: JSON.parse(ch.data), canWrite: acc.write, isOwner: !!acc.owner });
});

// Save: the client sends the version it last loaded. If someone saved a newer one in the meantime → 409.
router.put('/:id', (req, res, next) => {
  try {
    const ch = db.prepare('SELECT * FROM characters WHERE id = ?').get(Number(req.params.id));
    const acc = A.characterAccess(req.user, ch);
    if(!acc.write) return res.status(404).json({ error: 'Character does not exist or you do not have access to it.' });
    const version = V.int(req.body.version, 'version', { min: 1 });
    if(version !== ch.version && !req.body.force) return res.status(409).json({ error: 'Someone else saved this character in the meantime (another device or the DM).', serverVersion: ch.version, updatedAt: ch.updated_at });
    const json = V.obj(req.body.data, 'Character data', config.limits.characterBytes);
    const name = req.body.name ? V.str(req.body.name, 'Character name', { min: 1, max: 60 }) : ch.name;
    const t = now();
    const newVersion = ch.version + 1;
    db.transaction(() => {
      // move the old version into history (keep the last N)
      db.prepare('INSERT INTO character_versions (character_id, version, data, saved_at) VALUES (?,?,?,?)').run(ch.id, ch.version, ch.data, ch.updated_at);
      db.prepare(`DELETE FROM character_versions WHERE character_id = ? AND id NOT IN
                  (SELECT id FROM character_versions WHERE character_id = ? ORDER BY version DESC LIMIT ?)`).run(ch.id, ch.id, config.limits.versionsKept);
      db.prepare('UPDATE characters SET data = ?, name = ?, summary = ?, version = ?, updated_at = ? WHERE id = ?')
        .run(json, name, summarize(req.body.data), newVersion, t, ch.id);
    })();
    if(acc.dm) audit(req.user.id, 'character_dm_edit', `char:${ch.id}`, null, req.ip);
    res.json({ ok: true, version: newVersion, updatedAt: t });
  } catch(e){ next(e); }
});

router.patch('/:id', (req, res, next) => {    // rename / move to a campaign (owner only)
  try {
    const ch = db.prepare('SELECT * FROM characters WHERE id = ?').get(Number(req.params.id));
    if(!ch || (ch.owner_id !== req.user.id && !A.isAdmin(req.user))) return res.status(404).json({ error: 'Not found.' });
    const name = req.body.name !== undefined ? V.str(req.body.name, 'Name', { min: 1, max: 60 }) : ch.name;
    let cid = ch.campaign_id;
    if(req.body.campaignId !== undefined){ cid = V.optInt(req.body.campaignId, 'campaignId', { min: 1 }); if(cid && !A.canReadCampaign(req.user, cid)) return A.forbidden(res); }
    db.prepare('UPDATE characters SET name = ?, campaign_id = ? WHERE id = ?').run(name, cid, ch.id);
    res.json({ ok: true });
  } catch(e){ next(e); }
});

router.delete('/:id', (req, res) => {
  const ch = db.prepare('SELECT * FROM characters WHERE id = ?').get(Number(req.params.id));
  if(!ch || (ch.owner_id !== req.user.id && !A.isAdmin(req.user))) return res.status(404).json({ error: 'Not found.' });
  db.prepare('DELETE FROM characters WHERE id = ?').run(ch.id);
  audit(req.user.id, 'character_delete', `char:${ch.id}`, ch.name, req.ip);
  res.json({ ok: true });
});

router.get('/:id/versions', (req, res) => {
  const ch = db.prepare('SELECT * FROM characters WHERE id = ?').get(Number(req.params.id));
  if(!A.characterAccess(req.user, ch).read) return res.status(404).json({ error: 'Not found.' });
  res.json(db.prepare('SELECT version, saved_at savedAt, LENGTH(data) bytes FROM character_versions WHERE character_id = ? ORDER BY version DESC').all(ch.id));
});

router.post('/:id/restore', (req, res, next) => {
  try {
    const ch = db.prepare('SELECT * FROM characters WHERE id = ?').get(Number(req.params.id));
    if(!A.characterAccess(req.user, ch).write) return res.status(404).json({ error: 'Not found.' });
    const v = V.int(req.body.version, 'version', { min: 1 });
    const old = db.prepare('SELECT data FROM character_versions WHERE character_id = ? AND version = ?').get(ch.id, v);
    if(!old) return res.status(404).json({ error: 'Version does not exist.' });
    const t = now();
    db.transaction(() => {
      db.prepare('INSERT INTO character_versions (character_id, version, data, saved_at) VALUES (?,?,?,?)').run(ch.id, ch.version, ch.data, ch.updated_at);
      db.prepare('UPDATE characters SET data = ?, version = ?, updated_at = ? WHERE id = ?').run(old.data, ch.version + 1, t, ch.id);
    })();
    audit(req.user.id, 'character_restore', `char:${ch.id}`, `version ${v}`, req.ip);
    res.json({ ok: true, version: ch.version + 1 });
  } catch(e){ next(e); }
});

module.exports = router;
