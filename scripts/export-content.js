// Export content from the database to JSON in the same format seed.js reads (docs/CONTENT.md).
// Handy for backing up or sharing what you added/edited in the app's editor.
// Usage: node scripts/export-content.js <file.json> [--type spell] [--campaign <id>] [--all]
//   no switches     – base content (for all campaigns)
//   --campaign <id> – one campaign's content (the DM's homebrew)
//   --all           – base and all campaigns (campaign items have "campaign": id)
//   --type <type>   – only one type (spell, subclass, creature…)
// Images are not exported (they live in the database); the img field is omitted.
const fs = require('fs');
const { db } = require('../src/db');

const args = process.argv.slice(2);
const out = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--type' && args[args.indexOf(a) - 1] !== '--campaign');
if(!out){ console.error('Usage: node scripts/export-content.js <file.json> [--type spell] [--campaign <id>] [--all]'); process.exit(1); }
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const type = opt('--type'), camp = opt('--campaign'), all = args.includes('--all');

const where = [], params = [];
if(!all){ if(camp){ where.push('campaign_id = ?'); params.push(Number(camp)); } else where.push('campaign_id IS NULL'); }
if(type){ where.push('type = ?'); params.push(type); }
const rows = db.prepare(`SELECT campaign_id, type, key, name, data FROM content ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY type, name`).all(...params);

const items = rows.map(r => {
  const data = JSON.parse(r.data); delete data.img;
  const it = { type: r.type, key: r.key, name: r.name, data };
  if(all && r.campaign_id) it.campaign = r.campaign_id;
  return it;
});
fs.writeFileSync(out, JSON.stringify({ source: 'export ' + new Date().toISOString().slice(0, 10), version: 1, items }, null, 1) + '\n');
console.log(`[export] ${items.length} items → ${out}`);
