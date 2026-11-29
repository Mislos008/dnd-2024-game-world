# User guide

How to use **D&D 2024 – Game World** as an administrator, a Dungeon Master and a player.
(Installing the app is described in the [README](../README.md).)

**Contents**
1. [First start (administrator)](#1-first-start-administrator)
2. [Lobby](#2-lobby)
3. [Campaigns and inviting players](#3-campaigns-and-inviting-players)
4. [Character sheet](#4-character-sheet)
5. [Playing in a campaign (players)](#5-playing-in-a-campaign-players)
6. [DM table](#6-dm-table)
7. [Content editor](#7-content-editor)
8. [Rulebook](#8-rulebook)
9. [On a phone](#9-on-a-phone)
10. [Administration](#10-administration)
11. [Tips and troubleshooting](#11-tips-and-troubleshooting)

---

## 1. First start (administrator)

1. Open the app and log in as **`admin`** with the password **`admin`**.
2. A **Set a new password** dialog appears. Enter the current password (`admin` is filled in), your new
   password twice (at least 10 characters, letters and digits) and click **Save password**.
   Until you do this the account can't do anything else.
3. You are in the **lobby** – continue with [creating a campaign](#3-campaigns-and-inviting-players).

> Tip: any time an admin resets someone's password, that user also has to choose a new one at the next login.

---

## 2. Lobby

![Lobby](screenshots/lobby.jpg)

The lobby is the home page after logging in.

| Area | What it does |
|---|---|
| **My characters** | Your characters. Type a name, optionally pick a campaign and click **+ New character**. **Open** opens the sheet, ✎ renames, ✕ deletes. The drop-down moves a character into a campaign. **Import a character from a file** loads a sheet you exported earlier. |
| **Campaigns** | Campaigns you belong to, with buttons depending on your role (see below). |
| **Administration** | Only for admins: statistics, users, invites, campaigns, base content and the change log. |
| Top bar | **📖 Rulebook**, **📲 App** (install on a phone/desktop), **Change password**, **Log out**. |

Campaign buttons (DM):

| Button | Use |
|---|---|
| **🎲 DM table** | Run the session – party overview, combat, rewards ([section 6](#6-dm-table)). |
| **📚 Campaign content** | Homebrew for this campaign – monsters, spells, items… ([section 7](#7-content-editor)). |
| **👥 Players & invites** | Members of the campaign and invite codes. |
| **📖 Log** | Campaign journal; entries marked *shared* are visible to players. |
| **🎒 Party inventory** | Items shared by the whole party; every member can edit. |
| **⬇ Export campaign / ⬆ Import** | Save the whole campaign (content, encounters, journal, images) to a file / load it. |

Players see **Log** and **Party inventory** for their campaigns.

---

## 3. Campaigns and inviting players

1. **Admin:** in *Administration → Campaigns → New campaign* enter a **name** and the **DM's username**
   (empty = you) and click **+ Create campaign**.
2. **DM:** in the lobby click **👥 Players & invites → New invite** and send the code or link to a player.
3. **Player:** opens the link (or the *Register* page), enters the invite code, a username, a display name and
   a password. The account is created and **joins the campaign automatically**.
4. **Player:** in the lobby creates a character and picks the campaign in the drop-down
   (or moves an existing character into the campaign later).

An admin can also create invites without a campaign (*Invite (no campaign)*); the DM then adds the user in
*Players & invites*.

---

## 4. Character sheet

The sheet **saves automatically** to the server (the top bar shows *☁ saved*). Older versions can be restored
with **🕘 Versions** in the top bar.

### 4.1 Identity, class and level

![Top of the character sheet](screenshots/guide/sheet-top.jpg)

* **Character name** – click and type.
* **Class & level → ▾ Choose** – pick a class; its Hit Die, saving throws, proficiencies and starting equipment are applied.
  **+ Multiclass** adds a second class.
* **Species → ▾ Choose**, **Background → ▾ Choose** – choose and confirm the options they offer
  (ability score increases, skills, the origin feat…).
* **Subclass (from level 3) → ▾ Choose**.
* **Level −/+** – the **+** button opens the **level-up wizard** that shows what you gain (features, HP, spells, ASI).
* **Feats → + Add Feat** – pick a feat; ability increases and other effects are applied automatically.
* The **portrait** circle – click to upload a picture of your character.
* Pictures of your class, subclass and species appear above the sheet once chosen.

Buttons at the top: **⬇ Export / ⬆ Import** (save the character to a JSON file / load one), **📜 Rules**
(quick rules reference and conditions), **🖨 Print / PDF**, **✦ New** (blank sheet), **☕ Short Rest**
(spend Hit Dice) and **🛌 Long Rest** (restore HP, slots and resources).

### 4.2 Abilities, defence and hit points

![Abilities, AC and HP](screenshots/guide/sheet-stats.jpg)

* **Ability scores** – use **−/+** (or type). Modifiers, skills and saves update automatically;
  click a modifier, skill or save to **roll** it.
* **Armor Class ⚙ Configure** – choose armor and shield or unarmored defence; AC is calculated for you.
* **Initiative, Speed, Passive Perception, Proficiency** – calculated; click Initiative to roll it.
* **Hit points** – type an amount into the box under HP, pick the **damage type** and click **💥 Damage**,
  **💚 Heal** or **🛡 Temp HP**. Resistances and immunities are applied automatically.
* **Death saves** – at 0 HP click **Roll** (natural 20 = back up with 1 HP).
* **Concentration** – shows the spell you concentrate on; **⚡ I took damage** rolls the Constitution save.

### 4.3 Spells

* Open the **Spellbook / Grimoire**: search, filter by class and level, show rituals only.
* **+ Prepare** adds a spell to your prepared list; the sheet keeps track of how many you may prepare.
* **Cast ⚡** spends a spell slot of the level you choose and rolls attack/damage or healing automatically
  (with the upcast bonus). Spell slots are shown as pips; click a pip to mark it used.

### 4.4 Attacks, inventory and items

* **Attacks** – add weapons from the **weapon catalog**; attack and damage bonuses, Weapon Mastery and
  properties are calculated. Click the attack to roll it.
* **Inventory** – add gear from the catalog or your own items; weight and encumbrance are tracked, coins too.
* **Magic items** – add them from the item catalog; bonuses (AC, saves, attack, spell DC…) apply while the item
  is equipped/attuned.
* The trinket button in *Personality, Ideals, Bonds & Flaws* rolls on the d100 trinket table.

### 4.5 Dice

![Dice bar](screenshots/guide/dice-bar.jpg)

The bar at the bottom rolls any die: **d4 … d100**, **ADV / DIS** (the next d20 is rolled with Advantage or
Disadvantage), a **custom** expression such as `2d6+3`, and an optional **mod**. **Log ▾** shows the history.
In a campaign your rolls are also sent to the DM.

---

## 5. Playing in a campaign (players)

* Open your character – if it belongs to a campaign, the sheet **connects to the DM automatically**
  (🟢 *DM online* in the top bar).
* Your HP, AC, conditions and rolls are sent to the DM table live; damage, healing, items, gold and XP from the
  DM arrive on your sheet automatically.
* During combat an **encounter card** shows the enemies and the turn order. Click an enemy to make it your
  **target** – your attacks and spells then roll against it.

---

## 6. DM table

Open it from the lobby with **🎲 DM table**. Players whose character is in the campaign appear automatically
as soon as they open their sheet.

![DM table](screenshots/dm-table.jpg)

### 6.1 Party

![Party cards](screenshots/guide/dm-party.jpg)

Each player has a card with **AC**, **HP** and a status (*Unhurt, Hurt, Bloodied, Defeated*, death saves).

* **HP** box + **type…** + **💥** (damage) / **💚** (heal) – changes the player's HP on their sheet.
* **+ condition** – adds a condition (Poisoned, Prone…).
* **+ companion… → Give** – gives the player a companion/summon to track.
* **🎁 Send Drop / Item** – sends an item to the player's inventory.

Below: **🎲 Player rolls** – what the players rolled, live.

### 6.2 Rewards

![Rewards](screenshots/guide/dm-rewards.jpg)

* **Gold** – amount, **split** divides it among the party.
* **XP** – amount, tick *split* to divide it, **grant** sends it.
* **⬆ Level up (milestone)** – everyone gains a level.
* **Magic item → player → send** – gives a magic item to one player.

### 6.3 Combat

![Combat bar](screenshots/guide/dm-combat-bar.jpg)

* **▶ Start combat**, then **Next turn ▶ / ◀ Back** move through the turn order, **■ End** finishes combat.
* **🎲 Reroll initiative**, **🗑 Clear** (removes all enemies).
* *players see exact HP / players see AC* – what players see about enemies on their encounter card. By default
  players only see each enemy's **status** (*Unhurt, Hurt, Bloodied, Badly wounded, Defeated*) – no health bar,
  no numbers; ticking *players see exact HP* adds the health bar and the HP numbers.
* **Manage** – remove defeated or selected enemies, manage encounter images.
* **Area damage** – select enemies (click their cards), enter damage or a save (**save DEX DC 13**, type),
  then **Full / ½** or **🎲 Roll saves** – resistances are applied per enemy.

### 6.4 Turn order and adding enemies

![Turn order and Add enemy](screenshots/guide/dm-turn-order.jpg)

* **Turn order** – enemies and players sorted by initiative; type a number to change it. The current turn is
  highlighted. Players enter their own initiative from the sheet; **TO ORDER** adds a connected player.
* **Add enemy** – pick a creature from the **bestiary** drop-down (over 1 800 creatures) or keep
  *— custom enemy —* and fill in name, AC and HP. **Count** adds several at once, *roll HP* rolls hit points,
  *hidden* hides the enemy from players. Click **+ ADD**.

### 6.5 Enemy cards – attacking with a monster

![Enemy cards](screenshots/guide/dm-enemy-cards.jpg)

Each enemy has a card with its picture, **AC**, **HP** (current / max) and a health bar.

* **HP box + 💥 Damage / 💚 Heal** – change its hit points (resistances are applied).
* **+ condition**, **DM note…**, **▸ Stat block** (the full creature description).
* **Saves … ✎** – saving throws, resistances and immunities (✎ to edit).
* **Attacking** – at the bottom of the card:
  1. **🎯 target…** – choose the player character to attack,
  2. **normal / ADV / DIS** – how to roll,
  3. **send damage** (ticked by default) – a hit automatically reduces the player's HP on their sheet,
  4. click an **attack button**, e.g. **⚔ Bite +6 (2d10+4)**. The app rolls d20 + bonus against the player's AC,
     a natural 20 is a critical hit (double dice), and the result goes to the toast and the **Combat log**.
  * *Multiattack 2×* means: click two attacks.
  * **✎ attacks** edits the attacks (`Name +bonus dice Type`, e.g. `Scimitar +4 1d6+2 Slashing`) – use it for
    custom enemies.
* **change image / URL** – picture of the enemy (shown to players); *all …* applies it to all copies.

### 6.6 More DM tools

* **📚 Encounter library** – **💾 Save current** stores the current enemies under a name for later;
  **⬇ Export encounter / ⬆ Import** moves encounters between campaigns.
* **📜 Combat log** – every attack, save and damage roll.
* **🛠 DM Workshop** (top bar) – create homebrew weapons, spells, trackers and more on the fly.
* **📖 Rulebook** (top bar) – the SRD 5.2.1 PDF.

---

## 7. Content editor

![Content editor](screenshots/content-editor.jpg)

* **Admin:** lobby → *Administration* → **📚 Base content** – changes apply to everyone.
* **DM:** lobby → campaign → **📚 Campaign content** – new entries and edits apply **only to that campaign**.

1. Choose a **section** (Spells, Creatures, Magic items, Species…) and search by name. The label on the right of
   each entry shows its source (SRD, ToB 2, Deep Magic…, *homebrew*, *edited*).
2. Click an entry to see it. A DM changes a base entry with **Edit in campaign** (creates a campaign copy);
   **↺ Revert to base** removes the copy.
3. **+ New entry** opens an empty form:

![New entry form](screenshots/guide/editor-new.jpg)

* Fill in the **Form** (or edit the raw data in **JSON (advanced)**).
* **Upload image** – JPG/PNG/WEBP, resized automatically. A creature's image is used on the DM table too.
* Creatures: type, CR, AC, HP, speed, ability scores, senses/resistances and **attacks** – those become the
  attack buttons on the DM table.
* Click **Save**. Open sheets pick up the change after a reload.

Bulk import from files and the data format: [CONTENT.md](CONTENT.md).

---

## 8. Rulebook

**📖 Rulebook** (lobby or DM table) opens the official **SRD 5.2.1** PDF for every logged-in user: choose a
chapter in **Contents…**, move with **‹ ›** or the arrow keys, zoom with **− / +**. The app remembers the last page.
If your server has your own PDFs, the DM sees them in the book selector (marked 🔒).

---

## 9. On a phone

<img src="screenshots/mobile.jpg" alt="Character sheet on a phone" width="260" align="right">

The whole app works on phones; the sheet switches to a one-column layout.

* **Install it as an app:** lobby → **📲 App**. On Android/Chrome confirm *Install*; on iPhone use
  *Share → Add to Home Screen*. It then opens full-screen like a normal app.
* The dice bar stays at the bottom, the menu at the top.

<br clear="right">

---

## 10. Administration

Lobby → **Administration** (admins only):

* **Statistics** – users, campaigns, characters, content, images, sessions, database size; **Unused images**
  finds and deletes pictures nothing uses.
* **Users** – **Block** / unblock an account, **New password** (gives a temporary password that must be changed at
  the next login), role.
* **Invite (no campaign)** and **Recent invites**.
* **Campaigns** – create a campaign, open its **Content** and **Members**.
* **📚 Base content** – the content editor for everyone; **📜 Change log** – who did what and when.

---

## 11. Tips and troubleshooting

| Problem | Solution |
|---|---|
| A player doesn't appear on the DM table | The player must have their **sheet open** and the character must be **in the campaign**. |
| The page shows an old version after an update | Reload with **Ctrl+F5** (on a phone: close and reopen the app). |
| *Someone else saved this character* | You edited it on two devices (or the DM changed it) – choose which version to keep. **🕘 Versions** restores older ones. |
| An enemy has no attack buttons | It's a custom enemy or a creature without attacks – add them with **✎ attacks**. Enemies added before an update keep their old data: remove and add them again. |
| Forgot a password | An admin clicks **New password** next to the user. For the admin account: `node scripts/create-admin.js admin` on the server. |
| Too many requests (429) | Wait a minute – the app limits very fast repeated requests. |
