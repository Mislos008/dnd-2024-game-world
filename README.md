# ⚔ D&D 2024 – Game World

A self-hosted web app for a Dungeons & Dragons (2024 rules) group: accounts and invites, characters
stored on the server with version history, campaigns with a live DM table, a full interactive character
sheet with rules automation, a content editor and a built-in rulebook viewer.

**Everything in this repository is open:** the code is MIT-licensed and the game content comes only from
openly licensed sources – the **System Reference Document 5.2.1** (CC-BY-4.0) and open third-party books
(OGL 1.0a / CC-BY-4.0 / ORC) via [Open5e](https://open5e.com). See [Credits](#credits-and-licences).

> **Unofficial fan project** – not affiliated with, endorsed or sponsored by Wizards of the Coast.
> Compatible with fifth edition (5E 2024).

Made by **Mislos** · 📘 **[User guide](docs/USER_GUIDE.md)**

![DM table with an encounter](docs/screenshots/dm-table.jpg)

<table>
  <tr>
    <td width="70%" valign="top"><img src="docs/screenshots/sheet.jpg" alt="Character sheet"><br><sub>Character sheet</sub><br><br>
      <img src="docs/screenshots/content-editor.jpg" alt="Content editor"><br><sub>Content editor – 4 600+ open items with icons</sub><br><br>
      <img src="docs/screenshots/lobby.jpg" alt="Lobby"><br><sub>Lobby with campaigns and administration</sub></td>
    <td width="30%" valign="top"><img src="docs/screenshots/mobile.jpg" alt="Character sheet on a phone"><br><sub>On a phone (installable PWA)</sub></td>
  </tr>
</table>

```
Browser ──HTTPS──▶ nginx ──▶ Node.js (Express) on 127.0.0.1:3000 ──▶ SQLite (data/dnd.db)
                  (TLS, limits)  (auth, permissions, API, WebSocket)     (single file)
```

---

## Features

* **Character sheet** – abilities, skills, saves, HP & death saves, AC calculator, attacks with weapon mastery,
  spellbook with slots and one-click casting (damage dice for ~380 spells), class resources and features,
  multiclassing, level-up wizard, feats, species and background choices, inventory with weight and coins,
  magic items with automatic bonuses, conditions, Wild Shape / familiars / summons, short & long rest,
  dice roller with log, print view, export/import.
* **Campaigns** – roles (DM / player), invites, shared party inventory, DM journal, campaign export/import.
* **Live DM table** – WebSocket sync: party overview, initiative tracker, encounters with monsters from the
  bestiary (attacks and saves rolled automatically), damage with resistances, loot drops to players.
* **Content** – 1 344 core items from SRD 5.2.1 plus optional open packs: **4 653 items** in total
  (1 265 spells, 1 842 creatures, 1 074 magic items, species, backgrounds, feats…). Admins edit content for
  everyone, DMs add homebrew for their campaign.
* **Rulebook viewer** – the official SRD 5.2.1 PDF with chapters is included; you can add your own PDFs.
* **PWA** – installable on phones, mobile layout.
* **Security** – scrypt password hashes, HttpOnly sessions, CSRF tokens, origin checks, rate limits,
  server-side permission checks and input validation, audit log.

---

## 1. Project structure

| Path | Contents |
|---|---|
| `server.js` | entry point – sets up Express, security and routes |
| `src/config.js` | settings (port, DB path, limits) |
| `src/db.js` | database schema and migrations |
| `src/security.js` | passwords, sessions, CSRF, rate limits, headers |
| `src/validate.js` | input validation and content types |
| `src/access.js` | permissions – who may do what |
| `src/routes/` | API: `auth`, `content`, `characters`, `campaigns`, `images`, `books` |
| `src/realtime.js` | WebSocket rooms for the live DM table |
| `public/` | **public**: login, registration, styles, `api.js`, PWA files |
| `app/` | **protected** (logged-in only): lobby, content editor, character sheet, rulebook viewer |
| `seed/content.json` | core game content (SRD 5.2.1 + Open5e Core Concepts + original trinkets) |
| `seed/packs/` | optional open third-party content packs (`enabled.txt` selects them) |
| `seed/books/` | the SRD 5.2.1 PDF and its table of contents |
| `seed/SOURCES.md` | credits for every content source |
| `tools/open5e/` | scripts that rebuild the content from the Open5e API |
| `scripts/` | seeding, admin account, invites, backups, image import, content export |
| `deploy/` | systemd service, nginx config, backup cron |
| `docs/` | [user guide](docs/USER_GUIDE.md), [architecture](docs/ARCHITECTURE.md), [content format](docs/CONTENT.md) |

---

## 2. Try it locally

Node.js 20 or newer is required.

```bash
npm install
npm run seed                 # fill the database with core content + enabled packs
npm start                    # http://127.0.0.1:3000
```

**First login: `admin` / `admin`.** On the first start with an empty database the app creates this default
administrator. At the first login you must choose a new password – until then the account can't do anything else.
(Prefer the command line? `npm run admin -- alice` creates or resets an administrator any time.)

In development the session cookie is not marked `Secure`, so logging in works over plain HTTP.

---

## 3. Deploying to a server (Ubuntu / Debian)

The commands assume `sudo` and a running nginx.

### 3.1 Node.js
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs build-essential
```

### 3.2 User and files
The app runs as its own unprivileged user.
```bash
sudo useradd --system --home /opt/dnd-app --shell /usr/sbin/nologin dndapp
sudo git clone https://github.com/Mislos008/dnd-2024-game-world.git /opt/dnd-app
cd /opt/dnd-app
sudo npm ci --omit=dev
sudo mkdir -p data backups
sudo chown -R dndapp:dndapp data backups      # the app may write only here
sudo chmod 750 data backups
```

### 3.3 Database and first administrator
```bash
sudo -u dndapp node scripts/seed.js
```
After the service starts, log in as **`admin` / `admin`** and set your own password right away (the app forces it).
Do this before you make the site public. Alternatively create an administrator from the command line first:
`sudo -u dndapp node scripts/create-admin.js alice` – then no default account is created.

### 3.4 Service
```bash
sudo cp deploy/dnd-app.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dnd-app
curl http://127.0.0.1:3000/api/health          # {"ok":true}
```

### 3.5 nginx and HTTPS
1. Add the two `limit_req_zone` lines from the top of `deploy/nginx-dnd.conf` to the `http { }` block of `/etc/nginx/nginx.conf`.
2. Install the site config:
   ```bash
   sudo cp deploy/dnd_proxy_params /etc/nginx/dnd_proxy_params
   sudo cp deploy/nginx-dnd.conf /etc/nginx/sites-available/dnd
   sudo nano /etc/nginx/sites-available/dnd        # replace your-domain.example
   sudo ln -s /etc/nginx/sites-available/dnd /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. Certificate: `sudo apt-get install -y certbot python3-certbot-nginx && sudo certbot --nginx -d your-domain.example`

> In production the session cookie is sent over HTTPS only – without a certificate you can't log in (by design).

### 3.6 Firewall and backups
```bash
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
sudo cp deploy/backup.cron /etc/cron.d/dnd-backup      # daily database backup at 03:30, keeps 14
```

### 3.7 Updating
```bash
cd /opt/dnd-app
sudo -u dndapp node scripts/backup.js backups       # backup first
sudo git pull && sudo npm ci --omit=dev
sudo -u dndapp node scripts/seed.js --update        # refresh content
sudo systemctl restart dnd-app                      # DB migrations run automatically
```

### 3.8 Restoring a backup
```bash
sudo systemctl stop dnd-app
sudo -u dndapp cp backups/dnd-2026-…db data/dnd.db
sudo rm -f data/dnd.db-wal data/dnd.db-shm
sudo systemctl start dnd-app
```

---

## 4. Game content

### What's included
* **Core** (`seed/content.json`, always loaded): SRD 5.2.1 – 12 classes with their SRD subclasses, 9 species,
  4 backgrounds, 17 feats, 339 spells, 331 creatures, 253 magic items, weapons, armor, gear, Eldritch
  Invocations, Metamagic; conditions and languages from Open5e Core Concepts; an original d100 trinket table.
* **Packs** (`seed/packs/*.json`, optional): Tome of Beasts 1–3, Creature Codex, Black Flag SRD, Deep Magic,
  Deep Magic Extended, Spells That Don't Suck, Tome of Heroes, Vault of Magic, Tal'Dorei Campaign Setting,
  Warlock Archives, Kobold Press Compilation, Open5e Originals.
  All are enabled by default except Tome of Beasts 3 (the Open5e data lacks its creatures' attacks); comment a line out in `seed/packs/enabled.txt` and run
  `node scripts/seed.js --update` to remove a pack's items from new loads. A pack never replaces core items –
  duplicates get the pack name appended (e.g. "Goblin (tob-2023)").

### Adding your own content
* **Content editor** in the app (admin: for everyone; DM: homebrew for one campaign), with forms and JSON.
* **Files** in `seed/extra/*.json` (ignored by git) – `node scripts/seed.js --check`, then `--update`.
* **Export** what you created: `node scripts/export-content.js my.json`.

Format of every content type with examples: **[docs/CONTENT.md](docs/CONTENT.md)**.

### Rebuilding the content from Open5e
```bash
python3 tools/open5e/fetch.py ~/open5e-cache            # download the Open5e API v2 (~30 MB)
python3 tools/open5e/build_content.py ~/open5e-cache    # rewrite seed/content.json, seed/packs, SOURCES.md
```
App-specific automation (magic item bonuses, species choices, class tables) lives in
`tools/open5e/mechanics.json` and is merged during the build.

### Rulebooks (PDF)
The free **SRD 5.2.1** PDF is included and visible to every logged-in player in **📖 Rulebook**.
If you own other PDFs you may add them for your own group in `data/books/` (`phb.pdf`, `dmg.pdf`, `mm.pdf`;
admins and DMs only) – see `BOOKS` in `src/routes/books.js`. Never commit them.
Table of contents: `pip install pymupdf && python3 scripts/make-toc.py data/books/phb.pdf`.

### Pictures
Admins can upload a picture for any item in the content editor. For bulk import, put your own images in
`seed/images/` named as listed in `seed/images/manifest.json` and run
`node scripts/import-images.js seed/images` (`--dry` to test, `--force` to overwrite). Images live in the
database and survive `seed.js --update`.

---

## 5. First steps

The full **[user guide](docs/USER_GUIDE.md)** explains every screen with pictures. In short:

1. The **admin** logs in and creates a **campaign** in the lobby (with themselves or another user as DM).
2. The **DM** opens **👥 Players & invites** → **New invite** and sends the code or link to the players.
3. **Players** register with the invite (they join the campaign automatically) and create a **character**.
4. The **sheet** saves itself (the top bar shows "☁ saved"); older versions can be restored via **🕘 Versions**.
5. The **DM** adds homebrew in **📚 Campaign content** and runs sessions from the **DM table**
   (initiative, encounters, monsters). Players whose character is in the campaign connect automatically.

---

## 6. How it works (security notes)

- **Passwords** are stored only as salted `scrypt` hashes, compared in constant time. The default `admin`
  account and passwords reset by an admin must be changed at the next login (the API is blocked until then).
- **Sessions**: a random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production).
- **CSRF**: every change needs the `X-CSRF-Token` header and a matching `Origin`.
- **Permissions** are checked on the server for every request (`src/access.js`).
- **Validation** (`src/validate.js`): types, lengths, ranges and sizes.
- **Conflicts**: characters carry a version number; saving from a stale device returns `409` and the sheet asks
  which version to keep. Old versions are kept in the history.
- **Content**: base items have `campaign_id = NULL`; campaign items override base items with the same key.
- **Rate limits** in both nginx and the app; 5 wrong passwords lock the account for 15 minutes.
- **Live sync** (`/ws`): only with a valid session and from the app's own origin; rooms are campaigns.
- **Images**: resized in the browser, the server checks the real file type, size and permissions.
- **Audit log** records logins, content changes, invites and DM edits of characters.

---

## 7. Troubleshooting

| Problem | Where to look |
|---|---|
| Site is down | `sudo systemctl status dnd-app`, `sudo journalctl -u dnd-app -n 50` |
| 502 Bad Gateway | the app isn't running or isn't on port 3000 |
| Can't log in (production) | HTTPS is missing – the `Secure` cookie isn't stored over HTTP |
| "Invalid CSRF token" | reload the page (the session expired or you logged out elsewhere) |
| Player doesn't see the DM (🟡) | is the DM table open? is the character in the same campaign? does nginx have `location /ws`? |
| Campaign import fails (413) | nginx is missing the `location ~ ^/api/campaigns/\d+/import$` block with `client_max_body_size 30m` |
| "Forbidden request origin" | nginx doesn't pass the right `Host` – use `dnd_proxy_params` |
| HTTP 429 | too many requests – wait; limits are in `src/config.js` and nginx |

---

## Credits and licences

* **Code**: [MIT](LICENSE) © 2026 **Mislos**. If you use or fork the app, please keep the "Powered by Mislos" credit.
* **SRD 5.2.1**: This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards
  of the Coast LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2.1 is licensed under the Creative
  Commons Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.
* **Open5e**: content retrieved through the [Open5e](https://open5e.com) API – thank you!
* **Third-party packs**: Kobold Press / Open Design LLC, Green Ronin Publishing, Somanyrobots, Open5e –
  OGL 1.0a ([LICENSE-OGL.txt](LICENSE-OGL.txt), with Section 15), CC-BY-4.0 and ORC License.
  Full list with authors: **[seed/SOURCES.md](seed/SOURCES.md)**.
* **PDF.js** 3.11.174 – Apache License 2.0 (`app/vendor/pdfjs/LICENSE`).
* Details on what is and isn't included: [NOTICE.md](NOTICE.md).
