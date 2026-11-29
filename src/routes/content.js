// ════════════════════════════════════════════════════════════════
// /api/content – game content (spells, weapons, species, …)
//  • base content (SRD) has campaign_id NULL – only the admin changes it
//  • campaign homebrew is added / edited by that campaign's DM
// ════════════════════════════════════════════════════════════════
const express = require('express');
const { db, now, audit } = require('../db');
const V = require('../validate');
const A = require('../access');
const config = require('../config');
const router = express.Router();

const rowOut = r => ({ id: r.id, campaignId: r.campaign_id, type: r.type, key: r.key, name: r.name, source: r.source, hidden: !!r.hidden, updatedAt: r.updated_at, data: JSON.parse(r.data) });

router.get('/types', (req, res) => {
  const counts = Object.fromEntries(db.prepare('SELECT type, COUNT(*) n FROM content WHERE campaign_id IS NULL GROUP BY type').all().map(r => [r.type, r.n]));
  res.json(Object.entries(V.CONTENT_TYPES).map(([k, v]) => ({ type: k, label: v.label, baseCount: counts[k] || 0 })));
});

// GET /api/content?type=spell&campaign=3&q=fire&scope=all|base|homebrew
router.get('/', (req, res, next) => {
  try {
    const type = req.query.type ? V.contentType(String(req.query.type)) : null;
    const cid = V.optInt(req.query.campaign, 'campaign', { min: 1 });
    if(cid && !A.canReadCampaign(req.user, cid)) return A.forbidden(res);
    const scope = ['base', 'homebrew'].includes(req.query.scope) ? req.query.scope : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const where = [], args = [];
    if(type){ where.push('type = ?'); args.push(type); }
    if(scope === 'base') where.push('campaign_id IS NULL');
    else if(scope === 'homebrew'){ if(!cid) return res.json([]); where.push('campaign_id = ?'); args.push(cid); }
    else { if(cid){ where.push('(campaign_id IS NULL OR campaign_id = ?)'); args.push(cid); } else where.push('campaign_id IS NULL'); }
    if(q){ where.push('name LIKE ?'); args.push(`%${q}%`); }
    const rows = db.prepare(`SELECT * FROM content ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY type, name LIMIT 5000`).all(...args);
    res.json(rows.map(rowOut));
  } catch(e){ next(e); }
});

// Bundle for the sheet: base + campaign homebrew (homebrew with the same key overrides base, hidden items are skipped)
const bundleCache = new Map();   // campaign id (0 = base only) -> { tag, body }
router.get('/bundle', (req, res, next) => {
  try {
    const cid = V.optInt(req.query.campaign, 'campaign', { min: 1 });
    if(cid && !A.canReadCampaign(req.user, cid)) return A.forbidden(res);
    // cheap version stamp – the full bundle (several MB with packs) is rebuilt only when content changes
    const st = db.prepare('SELECT COUNT(*) n, MAX(updated_at) u, MAX(id) i, SUM(hidden) h FROM content WHERE campaign_id IS NULL OR campaign_id = ?').get(cid || -1);
    const tag = `W/"b${cid || 0}-${st.n}-${st.u}-${st.i}-${st.h || 0}"`;
    res.setHeader('Cache-Control', 'private, no-cache');           // browser keeps it, but always revalidates (304)
    res.setHeader('ETag', tag);
    if(req.get('if-none-match') === tag) return res.status(304).end();
    let c = bundleCache.get(cid || 0);
    if(!c || c.tag !== tag){
      const rows = db.prepare('SELECT * FROM content WHERE campaign_id IS NULL OR campaign_id = ? ORDER BY campaign_id IS NOT NULL').all(cid || -1);
      const map = new Map();
      for(const r of rows) map.set(r.type + ':' + r.key, r);          // campaign comes later in order → overrides base
      const out = {};
      for(const r of map.values()){ if(r.hidden) continue; (out[r.type] = out[r.type] || []).push({ key: r.key, name: r.name, source: r.source, data: JSON.parse(r.data) }); }
      c = { tag, body: JSON.stringify({ campaignId: cid, types: out }) };
      if(bundleCache.size > 50) bundleCache.clear();
      bundleCache.set(cid || 0, c);
    }
    res.type('application/json').send(c.body);
  } catch(e){ next(e); }
});

router.get('/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM content WHERE id = ?').get(Number(req.params.id));
  if(!r) return res.status(404).json({ error: 'Not found.' });
  if(r.campaign_id && !A.canReadCampaign(req.user, r.campaign_id)) return A.forbidden(res);
  res.json(rowOut(r));
});

function canWrite(user, campaignId){ return campaignId ? A.isDM(user, campaignId) : A.isAdmin(user); }
function parseBody(body){
  const type = V.contentType(String(body.type || ''));
  const name = V.str(body.name, 'Name', { min: 1, max: 120 });
  const key = body.key ? V.str(body.key, 'Key', { pattern: V.KEY }) : V.slug(name);
  const data = body.data && typeof body.data === 'object' ? body.data : {};
  data.name = data.name || name;
  V.CONTENT_TYPES[type].check(data);
  if(data.img !== undefined && data.img !== null && data.img !== '' && !/^\/api\/images\/\d+$/.test(String(data.img))) V.fail('img: only images uploaded to the app are allowed.');
  const json = V.obj(data, 'Data', config.limits.contentBytes);
  return { type, name, key, json };
}

router.post('/', (req, res, next) => {
  try {
    const cid = V.optInt(req.body.campaignId, 'campaignId', { min: 1 });
    if(!canWrite(req.user, cid)) return A.forbidden(res, cid ? 'Only the campaign DM can edit campaign content.' : 'Only the admin can edit base content.');
    if(cid && db.prepare('SELECT COUNT(*) n FROM content WHERE campaign_id = ?').get(cid).n >= config.limits.contentPerCampaign) return res.status(400).json({ error: 'The campaign has too many items.' });
    const p = parseBody(req.body);
    const exists = db.prepare('SELECT id FROM content WHERE IFNULL(campaign_id,0) = ? AND type = ? AND key = ?').get(cid || 0, p.type, p.key);
    if(exists) return res.status(409).json({ error: 'An item with this key already exists.', id: exists.id });
    const r = db.prepare('INSERT INTO content (campaign_id, type, key, name, data, source, created_by, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(cid, p.type, p.key, p.name, p.json, cid ? 'homebrew' : 'base', req.user.id, now());
    audit(req.user.id, 'content_create', `${p.type}:${p.key}`, cid ? `campaign ${cid}` : 'base', req.ip);
    res.status(201).json(rowOut(db.prepare('SELECT * FROM content WHERE id = ?').get(r.lastInsertRowid)));
  } catch(e){ next(e); }
});

router.put('/:id', (req, res, next) => {
  try {
    const r = db.prepare('SELECT * FROM content WHERE id = ?').get(Number(req.params.id));
    if(!r) return res.status(404).json({ error: 'Not found.' });
    if(!canWrite(req.user, r.campaign_id)) return A.forbidden(res);
    const p = parseBody({ ...req.body, type: r.type, key: r.key });
    const hidden = req.body.hidden ? 1 : 0;
    db.prepare('UPDATE content SET name = ?, data = ?, hidden = ?, updated_at = ? WHERE id = ?').run(p.name, p.json, hidden, now(), r.id);
    audit(req.user.id, 'content_update', `${r.type}:${r.key}`, null, req.ip);
    res.json(rowOut(db.prepare('SELECT * FROM content WHERE id = ?').get(r.id)));
  } catch(e){ next(e); }
});

// The DM copies a base item into the campaign and edits it (overrides it only in their campaign)
router.post('/:id/override', (req, res, next) => {
  try {
    const cid = V.int(req.body.campaignId, 'campaignId', { min: 1 });
    if(!A.isDM(req.user, cid)) return A.forbidden(res);
    const r = db.prepare('SELECT * FROM content WHERE id = ? AND campaign_id IS NULL').get(Number(req.params.id));
    if(!r) return res.status(404).json({ error: 'Base item not found.' });
    const ex = db.prepare('SELECT id FROM content WHERE campaign_id = ? AND type = ? AND key = ?').get(cid, r.type, r.key);
    if(ex) return res.json(rowOut(db.prepare('SELECT * FROM content WHERE id = ?').get(ex.id)));
    const n = db.prepare('INSERT INTO content (campaign_id, type, key, name, data, source, created_by, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(cid, r.type, r.key, r.name, r.data, 'override', req.user.id, now());
    audit(req.user.id, 'content_override', `${r.type}:${r.key}`, `campaign ${cid}`, req.ip);
    res.status(201).json(rowOut(db.prepare('SELECT * FROM content WHERE id = ?').get(n.lastInsertRowid)));
  } catch(e){ next(e); }
});

router.delete('/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM content WHERE id = ?').get(Number(req.params.id));
  if(!r) return res.status(404).json({ error: 'Not found.' });
  if(!canWrite(req.user, r.campaign_id)) return A.forbidden(res);
  db.prepare('DELETE FROM content WHERE id = ?').run(r.id);
  audit(req.user.id, 'content_delete', `${r.type}:${r.key}`, r.campaign_id ? `campaign ${r.campaign_id}` : 'base', req.ip);
  res.json({ ok: true });
});

module.exports = router;
