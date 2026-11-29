// Bulk-assign images to base content.
// Usage: node scripts/import-images.js <folder with manifest.json> [--force] [--dry]
//   manifest.json: [{ "type": "spell", "name": "Fireball", "file": "spell_fireball.webp" }, ...]
//   • the image is stored in the images table (campaign_id NULL = base), same as an admin upload
//   • an item that already has an image is left unchanged (unless --force)
//   • --dry only prints what would happen
const fs = require('fs');
const path = require('path');
const { db, now, audit } = require('../src/db');

const dir = process.argv[2];
const force = process.argv.includes('--force');
const dry = process.argv.includes('--dry');
if(!dir){ console.error('Usage: node scripts/import-images.js <folder> [--force] [--dry]'); process.exit(1); }
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));

const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const findRow = db.prepare('SELECT id, data FROM content WHERE campaign_id IS NULL AND type = ? AND lower(name) = lower(?)');
const insImg = db.prepare('INSERT INTO images (campaign_id, uploaded_by, mime, bytes, size, created_at) VALUES (NULL, NULL, ?, ?, ?, ?)');
const updRow = db.prepare('UPDATE content SET data = ?, updated_at = ? WHERE id = ?');

const stats = { set: 0, kept: 0, missing: [], nofile: 0, images: 0 };
// file from the manifest; if missing, tries the same name with another extension (.webp/.png/.jpg/.jpeg)
function resolveFile(file){
  const base = file.replace(/\.[^.]+$/, '');
  for(const f of [file, ...Object.keys(MIME).map(e => base + e)]){
    if(fs.existsSync(path.join(dir, f))) return f;
  }
  return null;
}
db.transaction(() => {
  const fileIds = {};
  for(const m of manifest){
    const row = findRow.get(m.type, m.name);
    if(!row){ stats.missing.push(`${m.type}:${m.name}`); continue; }
    const data = JSON.parse(row.data);
    if(data.img && !force && !String(data.img).startsWith('/content-icons/')){ stats.kept++; continue; }
    const file = resolveFile(m.file);
    if(!file){ stats.nofile++; continue; }
    if(!(file in fileIds)){
      const buf = fs.readFileSync(path.join(dir, file));
      const mime = MIME[path.extname(file).toLowerCase()];
      if(!mime) throw new Error('Unknown file type: ' + file);
      if(buf.length > 400 * 1024) throw new Error('Image too large (max 400 kB): ' + file);
      fileIds[file] = dry ? 0 : insImg.run(mime, buf, buf.length, now()).lastInsertRowid;
      stats.images++;
    }
    data.img = `/api/images/${fileIds[file]}`;
    if(!dry) updRow.run(JSON.stringify(data), now(), row.id);
    stats.set++;
  }
  if(!dry) audit(null, 'image_import', 'base', `${stats.set} items, ${stats.images} images`, null);
})();
console.log(`[images] ${dry ? '(dry run) ' : ''}assigned: ${stats.set}, new images: ${stats.images}, kept (already had an image): ${stats.kept}, no file (skipped): ${stats.nofile}`);
if(stats.missing.length) console.log('[images] not found in the database:', stats.missing.join(', '));
