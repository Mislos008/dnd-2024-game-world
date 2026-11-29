# Architecture

## Layers

| Layer | Technology | Role |
|---|---|---|
| Browser | HTML + JavaScript (sheet, lobby, editor) | display, sheet calculations, API calls |
| Reverse proxy | nginx | HTTPS, rate limits, compression, the only public entry point |
| Application | Node.js + Express | authentication, permissions, validation, API, WebSocket |
| Data | SQLite (`data/dnd.db`) | users, campaigns, characters, content, audit log |

Principle: **never trust the browser.** Everything that changes data is checked on the server – who you are,
whether you may do it and whether the data makes sense.

## Roles

| Role | Scope | May |
|---|---|---|
| **admin** | whole app | users, invites, campaigns, base content, audit log |
| **DM** | own campaign | members and invites, campaign homebrew and overrides, reading and editing characters in the campaign, encounters |
| **player** | own campaign | own characters; reading campaign content |

The admin role lives in `users`, DM and player roles in `campaign_members` – the same person can be a DM in one
campaign and a player in another.

## Database

```
users ─┬─< sessions
       ├─< campaign_members >─ campaigns ─┬─< content (homebrew)
       ├─< characters >───────────────────┤
       │        └─< character_versions    └─< encounters
       └─< invites
content (campaign_id NULL) = base content (seed/content.json + packs)
audit_log – action log
```

| Table | Key columns | Notes |
|---|---|---|
| `users` | username, pass_hash, role, disabled, failed_logins, locked_until | password only as scrypt hash |
| `sessions` | id (token), user_id, csrf, expires_at | token in an HttpOnly cookie |
| `invites` | code, campaign_id, expires_at, used_by | single use, 7 days |
| `campaigns` | name, description | |
| `campaign_members` | campaign_id, user_id, role (dm/player) | |
| `content` | campaign_id, **type**, **key**, name, data (JSON), source, hidden | unique (campaign, type, key) |
| `characters` | owner_id, campaign_id, name, data (JSON), **version** | optimistic locking |
| `character_versions` | character_id, version, data | last 20 versions |
| `encounters` | campaign_id, name, data, is_preset | the DM's active encounter (`__active__`) and encounter library (`is_preset = 1`) |
| `images` | campaign_id, mime, bytes, size | pictures of creatures, items and enemies (NULL = base) |
| `notes` | campaign_id, title, body, shared | campaign journal (shared = visible to players) |
| `party_items` | campaign_id, name, qty, note | shared party inventory |
| `audit_log` | user_id, action, target, detail, ip, at | |

### Content types (`content.type`)

`spell` · `weapon` · `armor` · `gear` · `species` · `background` · `feat` · `class` · `subclass` ·
`class_option` (invocations, metamagic…) · `magic_item` · `creature` · `language` · `condition` ·
`bastion_facility` · `trinket` – format: [CONTENT.md](CONTENT.md)

`data` has the same shape the sheet uses, so the sheet can use database content directly (`app/bridge.js`).

**Overrides:** a DM copies a base item into the campaign (`source = override`) and edits it. When the content
bundle for the sheet is built, the campaign item wins. Deleting the copy restores the original. `hidden` hides
an item within the campaign.

## API

All responses are JSON. Changes (POST/PUT/PATCH/DELETE) need the `X-CSRF-Token` header.

| Method and path | Who | Description |
|---|---|---|
| `POST /api/auth/login` | anyone | log in (attempt limit, account lock) |
| `POST /api/auth/logout` | logged in | log out |
| `GET /api/auth/me` | logged in | user, CSRF token, campaigns |
| `POST /api/auth/register` | with invite | new account |
| `POST /api/auth/password` | logged in | change password, logs out other devices |
| `GET /api/content/types` | logged in | content types and counts |
| `GET /api/content?type&campaign&scope&q` | campaign member | list items |
| `GET /api/content/bundle?campaign` | campaign member | all content for the sheet (base + campaign) |
| `POST /api/content` | DM (campaign) / admin (base) | new item |
| `PUT /api/content/:id` | DM / admin | edit |
| `POST /api/content/:id/override` | DM | copy a base item into the campaign |
| `DELETE /api/content/:id` | DM / admin | delete |
| `GET /api/characters` | logged in | my characters |
| `POST /api/characters` | logged in | new character (also import) |
| `GET /api/characters/:id` | owner, campaign DM, admin | character |
| `PUT /api/characters/:id` | owner, campaign DM | save with version (409 on conflict) |
| `PATCH /api/characters/:id` | owner | rename, move to a campaign |
| `DELETE /api/characters/:id` | owner | delete |
| `GET /api/characters/:id/versions` | readers | history |
| `POST /api/characters/:id/restore` | writers | restore a version |
| `GET/POST /api/campaigns` | member / admin | campaigns |
| `GET /api/campaigns/:id` | member | detail and members |
| `POST/DELETE /api/campaigns/:id/members` | DM | members |
| `GET /api/campaigns/:id/characters` | DM | campaign characters |
| `POST /api/campaigns/:id/invites` | DM | campaign invite |
| `GET/POST/DELETE /api/campaigns/:id/encounters` | DM | encounters and library |
| `PUT /api/campaigns/:id/encounters/active` | DM | autosave of the active encounter |
| `PUT /api/campaigns/:id/encounters/:eid` | DM | edit an encounter template |
| `GET/POST/PUT/DELETE /api/campaigns/:id/notes` | DM (players read shared) | campaign journal |
| `GET/POST/PATCH /api/campaigns/:id/party` | campaign member | party inventory |
| `GET /api/campaigns/:id/export` | DM | campaign export (JSON incl. images) |
| `POST /api/campaigns/:id/import` | DM | import (max 30 MB, images are remapped) |
| `GET /api/admin/stats` | admin | overview |
| `POST /api/admin/images/cleanup[?apply=1]` | admin | unused images (preview / delete) |
| `POST /api/images` | DM (campaign) / admin (base) | upload an image (data URL, max 400 kB) |
| `GET /api/images/:id` | campaign member | image |
| `DELETE /api/images/:id` | DM / admin | delete an image |
| `/api/admin/users`, `/invites`, `/audit` | admin | administration |
| `GET /books`, `/books/:id.pdf`, `/books/:id.toc.json` | logged in (SRD) / DM (own PDFs) | rulebook viewer |

## Security measures

| Threat | Measure |
|---|---|
| Password guessing | limits in nginx and the app, account lock after 5 failures, scrypt |
| Account enumeration | same response and timing for unknown usernames |
| Session theft via script | HttpOnly cookie, CSP, escaped output |
| CSRF | SameSite cookie, CSRF token, Origin check |
| Bot registrations | invite only, registration limit |
| Access to others' data | permission check on every request |
| Filling the server | limits on request size, characters, content items, versions |
| Forged data | type and range checks; the server sets the sender of live messages; the sheet sanitises received text |
| Data loss | daily backups, character version history |
| Bugs in the app | runs as an unprivileged user in a systemd sandbox, may write only to `data/` and `backups/` |

## Live connection (WebSocket `/ws`)

```
Player (sheet) ──wss──┐                         ┌──wss── DM (DM table)
                       └─▶ server: room = campaign ◀─┘
```

| Step | Server check |
|---|---|
| Connect | valid session (cookie), Origin = own site, DM = campaign DM, player = owner of a character in the campaign, max 6 connections per user |
| Message | JSON, max 600 kB, max ~15 messages/s (flood → disconnect), allowed types only |
| Player → DM | `SNAPSHOT` (character state, shape, companions), `PLAYER_INIT`, `PLAYER_HIT`, `PLAYER_ROLL` – the server rewrites the sender (`slot = C<character id>`) |
| DM → player | `DM_ENCOUNTER`, `DM_HP`, `DM_COND`, `DM_DROP`, `DM_COMPANION`, `DM_GOLD`, `DM_XP`, `DM_LEVELUP` – to one character or to everyone (`*`) |
| Status | `hello`, `dm` (DM online/offline), `presence` (connected players) |

The sheet kept its original peer-to-peer logic: `app/realtime.js` replaces the PeerJS connection objects with a
drop-in implementation that talks over the WebSocket. Data received over the connection is sanitised by the sheet
(text without HTML, real images only).
