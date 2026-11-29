// Database backup (safe even while the server is running). Keeps the last N backups.
// Usage: node scripts/backup.js [folder] [count]
const fs = require('fs'); const path = require('path');
const { db } = require('../src/db');
const dir = process.argv[2] || path.join(__dirname, '..', 'backups');
const keep = parseInt(process.argv[3] || '14', 10);
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `dnd-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.db`);
db.backup(file).then(() => {
  const all = fs.readdirSync(dir).filter(f => /^dnd-.*\.db$/.test(f)).sort();
  all.slice(0, Math.max(0, all.length - keep)).forEach(f => fs.unlinkSync(path.join(dir, f)));
  console.log(`[backup] ${file}`); process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
