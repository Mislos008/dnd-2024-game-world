// Fill the database with base content.
//   seed/content.json   – content shipped with the app (open SRD 5.2.1 content, D&D 2024 rules)
//   seed/extra/*.json   – your own additions (e.g. homebrew),
//                         loaded after content.json in alphabetical order; an item with the same
//                         type + key replaces the base one
// Usage:    node scripts/seed.js            – adds missing items
//           node scripts/seed.js --update   – also updates existing base items
//           node scripts/seed.js --check    – only checks the files, doesn't touch the database
// File format and examples: docs/CONTENT.md
const fs = require('fs'); const path = require('path');
const { KEY, slug, CONTENT_TYPES } = require('../src/validate');

const SEED = path.join(__dirname, '..', 'seed');
const update = process.argv.includes('--update');
const checkOnly = process.argv.includes('--check');

function load(file){
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch(e){ console.error(`[seed] ${path.relative(SEED, file)}: invalid JSON – ${e.message}`); process.exit(1); }
  return Array.isArray(raw) ? raw : (raw.items || []);
}

const files = [path.join(SEED, 'content.json')];
// optional third-party packs (seed/packs/<name>.json), enabled one per line in seed/packs/enabled.txt
const packDir = path.join(SEED, 'packs');
const enabledFile = path.join(packDir, 'enabled.txt');
const packFiles = new Set();
if(fs.existsSync(enabledFile)){
  for(const line of fs.readFileSync(enabledFile, 'utf8').split('\n')){
    const name = line.replace(/#.*/, '').trim(); if(!name) continue;
    const f = path.join(packDir, name.replace(/\.json$/, '') + '.json');
    if(!fs.existsSync(f)){ console.error(`[seed] packs/enabled.txt: pack "${name}" not found`); process.exit(1); }
    files.push(f); packFiles.add(f);
  }
}
const extraDir = path.join(SEED, 'extra');
if(fs.existsSync(extraDir)) files.push(...fs.readdirSync(extraDir).filter(f => f.endsWith('.json')).sort().map(f => path.join(extraDir, f)));

const merged = new Map();   // "type:key" → item (later file wins)
const errors = [];
for(const file of files){
  const rel = path.relative(SEED, file);
  let n = 0, replaced = 0;
  load(file).forEach((it, i) => {
    const where = `${rel} #${i + 1}${it && it.name ? ` (${it.name})` : ''}`;
    if(!it || typeof it !== 'object') return errors.push(`${where}: item must be an object`);
    const data = it.data && typeof it.data === 'object' ? it.data : null;
    const name = String(it.name || (data && (data.name || data.n)) || '').trim();
    if(!CONTENT_TYPES[it.type]) return errors.push(`${where}: unknown type "${it.type}" (allowed: ${Object.keys(CONTENT_TYPES).join(', ')})`);
    if(!name) return errors.push(`${where}: missing name`);
    if(!data) return errors.push(`${where}: missing data (object)`);
    let key = it.key || slug(name);
    let shown = name;
    // a pack never replaces content loaded before it – same key gets the pack name appended
    if(packFiles.has(file) && merged.has(it.type + ':' + key)){ const tag = path.basename(file, '.json'); key = (key + '-' + tag).slice(0, 80); shown = `${name} (${tag})`; }
    if(!KEY.test(key)) return errors.push(`${where}: invalid key "${key}" (lowercase letters, digits, hyphens)`);
    try { CONTENT_TYPES[it.type].check(data); } catch(e){ return errors.push(`${where}: ${e.message}`); }
    const id = it.type + ':' + key;
    if(merged.has(id)) replaced++;
    merged.set(id, { type: it.type, key, name: shown, data: shown !== name ? Object.assign({}, data, data.n ? { n: shown } : { name: shown }) : data });
    n++;
  });
  console.log(`[seed] ${rel}: ${n} items${replaced ? `, of which ${replaced} replace earlier ones` : ''}`);
}
if(errors.length){
  console.error(`[seed] errors (${errors.length}):\n  ` + errors.slice(0, 50).join('\n  ') + (errors.length > 50 ? '\n  …' : ''));
  process.exit(1);
}
if(checkOnly){ console.log(`[seed] check OK, ${merged.size} items in total`); process.exit(0); }

const { db, now } = require('../src/db');
const ins = db.prepare("INSERT INTO content (campaign_id, type, key, name, data, source, updated_at) VALUES (NULL,?,?,?,?,'base',?)");
const upd = db.prepare("UPDATE content SET name = ?, data = ?, updated_at = ? WHERE campaign_id IS NULL AND type = ? AND key = ?");
const has = db.prepare('SELECT data FROM content WHERE campaign_id IS NULL AND type = ? AND key = ?');
let added = 0, updated = 0, kept = 0;
db.transaction(() => {
  for(const it of merged.values()){
    const ex = has.get(it.type, it.key);
    if(ex){
      if(!update){ kept++; continue; }
      // an image assigned later (editor / import-images.js) is not in the seed file – keep it
      const old = JSON.parse(ex.data); const nd = Object.assign({}, it.data);
      if(old.img && !nd.img) nd.img = old.img;
      upd.run(it.name, JSON.stringify(nd), now(), it.type, it.key); updated++;
    } else { ins.run(it.type, it.key, it.name, JSON.stringify(it.data), now()); added++; }
  }
})();
console.log(`[seed] added: ${added}, updated: ${updated}, unchanged: ${kept}${kept && !update ? ' (apply changes to existing items with --update)' : ''}`);
