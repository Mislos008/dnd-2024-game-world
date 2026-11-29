// Configuration from environment variables (systemd / .env). Sensible defaults for development.
const path = require('path');
const root = path.join(__dirname, '..');

module.exports = {
  root,
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '127.0.0.1',              // backend listens locally only; outside traffic goes through nginx
  dbPath: process.env.DB_PATH || path.join(root, 'data', 'dnd.db'),
  production: process.env.NODE_ENV === 'production',
  sessionDays: parseInt(process.env.SESSION_DAYS || '14', 10),
  trustProxy: process.env.TRUST_PROXY !== '0',        // behind nginx – real IP from X-Forwarded-For
  limits: {
    jsonBody: '2mb',            // max request size (character with portrait)
    characterBytes: 1_800_000,  // max size of character data
    contentBytes: 200_000,      // max size of one content item
    charactersPerUser: 30,
    contentPerCampaign: 3000,
    versionsKept: 20            // how many older character versions to keep
  }
};
