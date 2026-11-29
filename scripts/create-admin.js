// Create the first admin (or set a new password for an existing one).
// Usage: node scripts/create-admin.js <username>   – the password is entered hidden
const readline = require('readline');
const { db, now } = require('../src/db');
const S = require('../src/security');
const V = require('../src/validate');
const username = process.argv[2];
if(!username || !V.USERNAME.test(username)){ console.error('Usage: node scripts/create-admin.js <username>  (3–32 characters: a-z 0-9 . _ -)'); process.exit(1); }
function ask(q){
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if(!rl.muted) rl.output.write(s); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); res(a); }); rl.muted = true;
  });
}
(async () => {
  const pw = process.env.ADMIN_PASSWORD || await ask('Password: ');
  const p = S.passwordProblem(pw); if(p){ console.error(p); process.exit(1); }
  if(!process.env.ADMIN_PASSWORD){ const pw2 = await ask('Password again: '); if(pw !== pw2){ console.error('Passwords do not match.'); process.exit(1); } }
  const ex = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if(ex){ db.prepare("UPDATE users SET pass_hash = ?, role = 'admin', disabled = 0, failed_logins = 0, locked_until = NULL WHERE id = ?").run(S.hashPassword(pw), ex.id); console.log(`[admin] ${username}: password changed, role admin.`); }
  else { db.prepare("INSERT INTO users (username, display_name, pass_hash, role, created_at) VALUES (?,?,?,'admin',?)").run(username, username, S.hashPassword(pw), now()); console.log(`[admin] created admin ${username}.`); }
})();
