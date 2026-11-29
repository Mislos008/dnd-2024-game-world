// ════════════════════════════════════════════════════════════════
// /books – rulebooks (PDF)
//  • the free one (SRD 5.2.1, CC-BY-4.0) is bundled in seed/books and visible to every logged-in user
//  • paid books the admin adds personally to data/books (outside public folders);
//    the server serves them only to a logged-in admin or the DM of at least one campaign
//  • outside /api on purpose: the book viewer reads the PDF in chunks (Range),
//    so it would needlessly hit the API limits
// ════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('../config');
const { db, audit } = require('../db');
const A = require('../access');
const router = express.Router();

const DIR = process.env.BOOKS_DIR || path.join(path.dirname(config.dbPath), 'books');
const BUNDLED = path.join(__dirname, '..', '..', 'seed', 'books');
// access: 'all' = every logged-in user, 'dm' = only admin and campaign DMs
// (add your own book with a line here and a file in data/books)
const BOOKS = {
  phb: { title: "Player's Handbook (2024)", file: 'phb.pdf', access: 'dm' },
  dmg: { title: "Dungeon Master's Guide (2024)", file: 'dmg.pdf', access: 'dm' },
  mm:  { title: 'Monster Manual (2025)', file: 'mm.pdf', access: 'dm' },
  srd: { title: 'SRD 5.2.1 – free rules (CC-BY-4.0)', file: 'srd.pdf', access: 'all' },
};

// book file: data/books first (your own copy wins), then the bundled seed/books
function bookFile(b, f = b.file){
  for(const d of [DIR, BUNDLED]){ const p = path.join(d, f); if(fs.existsSync(p)) return p; }
  return null;
}

function isDm(u){
  if(!u) return false;
  if(A.isAdmin(u)) return true;
  return !!db.prepare("SELECT 1 FROM campaign_members WHERE user_id = ? AND role = 'dm' LIMIT 1").get(u.id);
}
function canView(u, b){ return !!u && (b.access === 'all' || isDm(u)); }

// list of rulebooks the user may access and that actually exist on the server
router.get('/', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if(!req.user) return res.status(401).json([]);
  res.json(Object.entries(BOOKS)
    .filter(([, b]) => canView(req.user, b) && bookFile(b))
    .map(([id, b]) => ({ id, title: b.title, access: b.access })));
});

// the book's table of contents (chapters → pages) is pre-generated so the viewer doesn't have to scan the whole PDF
router.get('/:id.toc.json', (req, res) => {
  const b = BOOKS[req.params.id];
  if(!b) return res.status(404).end();
  if(!canView(req.user, b)) return A.forbidden(res, 'Only a DM can view this rulebook.');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  const toc = bookFile(b, b.file.replace(/\.pdf$/, '.toc.json'));
  if(!toc) return res.json({ toc: [] });
  res.sendFile(toc, err => { if(err && !res.headersSent) res.json({ toc: [] }); });
});

const opened = new Map();   // log the book being opened, not every PDF chunk
router.get('/:id.pdf', (req, res) => {
  const b = BOOKS[req.params.id];
  if(!b) return res.status(404).end();
  if(!canView(req.user, b)) return A.forbidden(res, 'Only a DM can view this rulebook.');
  const file = bookFile(b);
  if(!file) return res.status(404).end();
  const k = req.user.id + ':' + req.params.id, t = Date.now();
  if(!opened.has(k) || t - opened.get(k) > 3600_000){ opened.set(k, t); audit(req.user.id, 'book_open', req.params.id, null, req.ip); }
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Accel-Buffering', 'no');            // nginx: don't buffer 85 MB into a temp file
  res.sendFile(file, { acceptRanges: true, lastModified: true }, err => {
    if(err && !res.headersSent) res.status(err.status || 500).end();
  });
});

module.exports = router;
