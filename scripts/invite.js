// Create an invite from the command line. Usage: node scripts/invite.js [campaignId]
const crypto = require('crypto');
const { db, now } = require('../src/db');
const cid = process.argv[2] ? Number(process.argv[2]) : null;
const code = crypto.randomBytes(9).toString('base64url').replace(/[_-]/g, 'x').toUpperCase().match(/.{1,4}/g).join('-');
db.prepare("INSERT INTO invites (code, role, campaign_id, created_at, expires_at) VALUES (?, 'user', ?, ?, ?)").run(code, cid, now(), now() + 7 * 86400_000);
console.log(`Invite (valid for 7 days): ${code}`);
