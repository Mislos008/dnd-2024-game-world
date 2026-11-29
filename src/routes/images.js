// ════════════════════════════════════════════════════════════════
// /api/images – images stored in the database
//  • uploaded by the DM (for a campaign) or admin (base); the browser downsizes the image first
//  • the server checks the type by file content (not by name) and the size
//  • only a logged-in campaign member may read it (or anyone logged in, for base images)
// ════════════════════════════════════════════════════════════════
const express = require('express');
const { db, now, audit } = require('../db');
const V = require('../validate');
const A = require('../access');
const router = express.Router();
const MAX_BYTES = 400 * 1024, MAX_PER_CAMPAIGN = 1500;

function sniff(buf){
  if(buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if(buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]))) return 'image/png';
  if(buf.length > 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

router.post('/', (req, res, next) => {
  try {
    const cid = V.optInt(req.body.campaignId, 'campaignId', { min: 1 });
    if(cid ? !A.isDM(req.user, cid) : !A.isAdmin(req.user)) return A.forbidden(res, 'Images can be uploaded by the campaign DM or an admin.');
    const m = typeof req.body.data === 'string' && req.body.data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if(!m) return res.status(400).json({ error: 'Expected a JPEG, PNG or WEBP image.' });
    const buf = Buffer.from(m[2], 'base64');
    if(buf.length > MAX_BYTES) return res.status(400).json({ error: `Image is too large (max ${MAX_BYTES / 1024} kB).` });
    const mime = sniff(buf); if(!mime) return res.status(400).json({ error: 'The file is not a valid image.' });
    if(cid && db.prepare('SELECT COUNT(*) n FROM images WHERE campaign_id = ?').get(cid).n >= MAX_PER_CAMPAIGN) return res.status(400).json({ error: 'The campaign has too many images.' });
    const r = db.prepare('INSERT INTO images (campaign_id, uploaded_by, mime, bytes, size, created_at) VALUES (?,?,?,?,?,?)').run(cid, req.user.id, mime, buf, buf.length, now());
    audit(req.user.id, 'image_upload', `img:${r.lastInsertRowid}`, cid ? `campaign ${cid}` : 'base', req.ip);
    res.status(201).json({ id: r.lastInsertRowid, url: `/api/images/${r.lastInsertRowid}`, size: buf.length });
  } catch(e){ next(e); }
});

router.get('/:id', (req, res) => {
  const img = db.prepare('SELECT * FROM images WHERE id = ?').get(Number(req.params.id));
  if(!img || (img.campaign_id && !A.canReadCampaign(req.user, img.campaign_id))) return res.status(404).end();
  res.setHeader('Content-Type', img.mime);
  res.setHeader('Cache-Control', 'private, max-age=604800, immutable');   // an image never changes under the same ID
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.end(img.bytes);
});

router.delete('/:id', (req, res) => {
  const img = db.prepare('SELECT id, campaign_id FROM images WHERE id = ?').get(Number(req.params.id));
  if(!img) return res.status(404).json({ error: 'Not found.' });
  if(img.campaign_id ? !A.isDM(req.user, img.campaign_id) : !A.isAdmin(req.user)) return A.forbidden(res);
  db.prepare('DELETE FROM images WHERE id = ?').run(img.id);
  res.json({ ok: true });
});

module.exports = router;
