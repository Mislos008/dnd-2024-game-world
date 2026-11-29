// ════════════════════════════════════════════════════════════════
// DATABASE (SQLite) – schema and migrations
// One file: data/dnd.db. Migrations run automatically on startup.
// ════════════════════════════════════════════════════════════════
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const config = require('./config');

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');     // concurrent reads during writes
db.pragma('foreign_keys = ON');      // enforce relations between tables
db.pragma('busy_timeout = 5000');

// Each migration runs once; the version number is in PRAGMA user_version.
const MIGRATIONS = [
  // 1 – base
  `
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name  TEXT NOT NULL,
    pass_hash     TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
    disabled      INTEGER NOT NULL DEFAULT 0,
    failed_logins INTEGER NOT NULL DEFAULT 0,
    locked_until  INTEGER,
    created_at    INTEGER NOT NULL,
    last_login    INTEGER
  );
  CREATE TABLE sessions (
    id          TEXT PRIMARY KEY,               -- random token (in cookie)
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf        TEXT NOT NULL,                  -- anti-CSRF token
    created_at  INTEGER NOT NULL,
    expires_at  INTEGER NOT NULL,
    ip          TEXT, user_agent TEXT
  );
  CREATE INDEX idx_sessions_user ON sessions(user_id);
  CREATE TABLE invites (
    code        TEXT PRIMARY KEY,
    role        TEXT NOT NULL DEFAULT 'user',
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  INTEGER NOT NULL,
    expires_at  INTEGER NOT NULL,
    used_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    used_at     INTEGER
  );
  CREATE TABLE campaigns (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  INTEGER NOT NULL
  );
  CREATE TABLE campaign_members (
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role        TEXT NOT NULL CHECK (role IN ('dm','player')),
    joined_at   INTEGER NOT NULL,
    PRIMARY KEY (campaign_id, user_id)
  );
  -- Game content: spells, weapons, species… campaign_id NULL = base content (SRD), otherwise campaign homebrew
  CREATE TABLE content (
    id          INTEGER PRIMARY KEY,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,
    key         TEXT NOT NULL,
    name        TEXT NOT NULL,
    data        TEXT NOT NULL,                  -- JSON
    source      TEXT NOT NULL DEFAULT 'homebrew',
    hidden      INTEGER NOT NULL DEFAULT 0,     -- DM can hide an item in the campaign
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at  INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX idx_content_unique ON content(IFNULL(campaign_id,0), type, key);
  CREATE INDEX idx_content_type ON content(type, campaign_id);
  CREATE TABLE characters (
    id          INTEGER PRIMARY KEY,
    owner_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
    name        TEXT NOT NULL,
    summary     TEXT NOT NULL DEFAULT '',       -- e.g. "Rogue 3 · Elf"
    data        TEXT NOT NULL,                  -- JSON sheet state
    version     INTEGER NOT NULL DEFAULT 1,     -- protects against overwrites from two devices
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
  );
  CREATE INDEX idx_characters_owner ON characters(owner_id);
  CREATE TABLE character_versions (             -- history for restore
    id           INTEGER PRIMARY KEY,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    version      INTEGER NOT NULL,
    data         TEXT NOT NULL,
    saved_at     INTEGER NOT NULL
  );
  CREATE INDEX idx_charver ON character_versions(character_id, version);
  CREATE TABLE encounters (
    id          INTEGER PRIMARY KEY,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    data        TEXT NOT NULL,
    is_preset   INTEGER NOT NULL DEFAULT 0,
    updated_at  INTEGER NOT NULL
  );
  CREATE TABLE audit_log (
    id        INTEGER PRIMARY KEY,
    user_id   INTEGER,
    action    TEXT NOT NULL,
    target    TEXT,
    detail    TEXT,
    ip        TEXT,
    at        INTEGER NOT NULL
  );
  CREATE INDEX idx_audit_at ON audit_log(at);
  `,
  // 2 – images (creatures, enemies in encounters, …) stored in the database
  `
  CREATE TABLE images (
    id          INTEGER PRIMARY KEY,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,   -- NULL = base content
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    mime        TEXT NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
    bytes       BLOB NOT NULL,
    size        INTEGER NOT NULL,
    created_at  INTEGER NOT NULL
  );
  CREATE INDEX idx_images_campaign ON images(campaign_id);
  `,
  // 3 – campaign log and shared party inventory
  `
  CREATE TABLE notes (
    id          INTEGER PRIMARY KEY,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    author_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL DEFAULT '',
    shared      INTEGER NOT NULL DEFAULT 0,          -- 1 = players can see it too
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
  );
  CREATE INDEX idx_notes_campaign ON notes(campaign_id, updated_at);
  CREATE TABLE party_items (
    id          INTEGER PRIMARY KEY,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    qty         INTEGER NOT NULL DEFAULT 1,
    note        TEXT NOT NULL DEFAULT '',
    added_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at  INTEGER NOT NULL
  );
  CREATE INDEX idx_party_campaign ON party_items(campaign_id);
  `,
  // 4 – forced password change (default admin account, passwords reset by an admin)
  `ALTER TABLE users ADD COLUMN must_change_pw INTEGER NOT NULL DEFAULT 0;`
];

function migrate(){
  const current = db.pragma('user_version', { simple: true });
  for(let v = current; v < MIGRATIONS.length; v++){
    db.transaction(() => { db.exec(MIGRATIONS[v]); db.pragma(`user_version = ${v + 1}`); })();
    console.log(`[db] migration ${v + 1} done`);
  }
}
migrate();

const now = () => Date.now();
function audit(userId, action, target, detail, ip){
  db.prepare('INSERT INTO audit_log (user_id, action, target, detail, ip, at) VALUES (?,?,?,?,?,?)')
    .run(userId || null, action, target || null, detail ? String(detail).slice(0, 500) : null, ip || null, now());
}

module.exports = { db, now, audit };
