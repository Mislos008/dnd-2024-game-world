# Game content – format and how to add your own

Game content (spells, classes, species, items, creatures…) lives in the database. `npm run seed` fills it from
`seed/content.json` (SRD 5.2.1 core, **1344 items**) and the packs enabled in `seed/packs/enabled.txt`.
Every item has a `src` field naming its source (shown in the app).

## Ways to add content

### 1. In-app content editor (easiest)
* **Admin** – lobby → *Content editor* → pick a section → **+ New item** or edit an existing one. Visible to everyone.
* **Campaign DM** – the editor opened from a campaign adds content **only to that campaign** (homebrew) or overrides a base item for it.
* Every item has a **Form** and a **JSON** tab; a picture can be uploaded with the item.

Save what you created to a file (backup, sharing with another group):

```bash
node scripts/export-content.js mine.json                 # base content
node scripts/export-content.js campaign.json --campaign 3  # one campaign's homebrew
node scripts/export-content.js spells.json --type spell   # spells only
```

### 2. In bulk from a file
1. Create a file in `seed/extra/`, e.g. `seed/extra/homebrew.json` (files there are git-ignored).
2. Check it: `node scripts/seed.js --check`
3. Load it: `node scripts/seed.js --update` (then reload the page).

An item with the same `type` + `key` as an earlier file **replaces** it; a new `key` adds an item; without `key`
one is made from `name`. Files load in alphabetical order. Example: `seed/extra/example.json.example`.

```json
{
  "items": [
    { "type": "spell", "key": "spark-bolt", "name": "Spark Bolt", "data": { "...": "..." } },
    { "type": "creature", "name": "Cave Sprite", "data": { "...": "..." } }
  ]
}
```

> Only publish content you have the right to share (your own writing or openly licensed material with its credits).

### 3. Packs
Third-party open content is in `seed/packs/<document>.json`; enable or disable packs in `seed/packs/enabled.txt`.
Rebuild everything from Open5e with `tools/open5e/` (see README).

---

## Format of each content type

Each item: `type`, `key` (lowercase letters, digits, hyphens), `name`, `data`. The fields below are those the
character sheet uses; extra fields are kept and shown in the editor.


### `spell` – Spells (339 in core)

`level` 0–9 (0 = cantrip), `classes` list of class names, `concentration`/`ritual` true/false, `desc`, `upcast` (higher levels). Optional `dice` `{d, t, up, save, attack}` enables one-click damage rolls.

Fields: `id`, `name`, `level`, `school`, `time`, `range`, `components`, `duration`, `concentration`, `ritual`, `classes`, `src`, `desc`, `upcast`, `dice`

```json
{
 "type": "spell",
 "key": "fireball",
 "name": "Fireball",
 "data": {
  "id": "fireball",
  "name": "Fireball",
  "level": 3,
  "school": "Evocation",
  "time": "Action",
  "range": "150 ft",
  "components": "V, S, M (a ball of bat guano and sulfur)",
  "duration": "Instantaneous",
  "concentration": false,
  "ritual": false,
  "classes": [
   "Sorcerer",
   "Wizard"
  ],
  "desc": "A bright streak flashes from you to a point you choose within range and then blossoms with a low roar into a fiery explosion. Each creature in a 20-foot-radius Sphere centered on that point makes a Dexterity saving throw, taking 8d6 Fire damage on a failed save or half as much damage on a successful…",
  "upcast": "The damage increases by 1d6 for each spell slot level above 3.",
  "dice": {
   "d": "8d6",
   "t": "Fire",
   "up": "1d6",
   "save": "dex"
  },
  "src": "System Reference Document 5.2"
 }
}
```


### `weapon` – Weapons (38 in core)

`dmg` die (`1d8`), `type` e.g. `Martial Melee`, `props`, `mastery`.

Fields: `name`, `type`, `dmg`, `dmgType`, `props`, `mastery`, `weight`, `cost`, `src`

```json
{
 "type": "weapon",
 "key": "longsword",
 "name": "Longsword",
 "data": {
  "name": "Longsword",
  "type": "Martial Melee",
  "dmg": "1d8",
  "dmgType": "Slashing",
  "props": [
   "Versatile (1d10)"
  ],
  "mastery": "Sap",
  "weight": 3,
  "cost": "15 GP",
  "src": "System Reference Document 5.2"
 }
}
```


### `armor` – Armor (13 in core)

`mode`: `light`/`medium`/`heavy`/`shield`, `base` AC, `dexCap` max DEX bonus (`null` = unlimited).

Fields: `name`, `mode`, `base`, `str`, `stealthDis`, `weight`, `cost`, `src`, `dexCap`

```json
{
 "type": "armor",
 "key": "chain-mail",
 "name": "Chain Mail",
 "data": {
  "name": "Chain Mail",
  "mode": "heavy",
  "base": 16,
  "dexCap": 0,
  "str": 13,
  "stealthDis": true,
  "weight": 55,
  "cost": "75 GP",
  "src": "System Reference Document 5.2"
 }
}
```


### `gear` – Gear and tools (146 in core)

Fields: `name`, `weight`, `category`, `desc`, `src`, `cost`

```json
{
 "type": "gear",
 "key": "rope",
 "name": "Rope",
 "data": {
  "name": "Rope",
  "weight": 5.0,
  "cost": "1 GP",
  "category": "Gear",
  "desc": "As a Utilize action, you can tie a knot with Rope if you succeed on a DC 10 Dexterity (Sleight of Hand) check. The Rope can be burst with a successful DC 20 Strength (Athletics) check. You can bind an unwilling creature with the Rope only if the creature has the Grappled, Incapacitated, or Restraine…",
  "src": "System Reference Document 5.2"
 }
}
```


### `species` – Species (9 in core)

Fields: `name`, `size`, `speed`, `darkvision`, `traits`, `new2024`, `src`, `options`, `hpPerLevel`

```json
{
 "type": "species",
 "key": "dwarf",
 "name": "Dwarf",
 "data": {
  "name": "Dwarf",
  "size": "Medium",
  "speed": 30,
  "darkvision": 120,
  "traits": [
   "Darkvision: You have Darkvision with a range of 120 feet.",
   "Dwarven Resilience: You have Resistance to Poison damage. You also have Advantage on saving throws you make to avoid or end the Poisoned condition.",
   "Dwarven Toughness: Your Hit Point maximum increases by 1, and it increases by 1 again whenever you gain a level.",
   "Stonecunning: As a Bonus Action, you gain Tremorsense with a range of 60 feet for 10 minutes. You must be on a stone surface or touching a stone surface to use this Tremorsense. The stone can be natural or worked.\n\nYou can use this Bonus Action a number of times equal to your Proficiency Bonus, and you regain all expended uses when you finish a Long Rest."
  ],
  "hpPerLevel": 1,
  "new2024": false,
  "src": "System Reference Document 5.2"
 }
}
```


### `background` – Backgrounds (4 in core)

Fields: `name`, `abilities`, `feat`, `skills`, `tool`, `equip`, `benefits`, `src`

```json
{
 "type": "background",
 "key": "soldier",
 "name": "Soldier",
 "data": {
  "name": "Soldier",
  "abilities": [
   "str",
   "dex",
   "con"
  ],
  "feat": "Savage Attacker",
  "skills": [
   "Athletics",
   "Intimidation"
  ],
  "tool": "Choose one kind of Gaming Set",
  "equip": "*Choose A or B:* (A) Spear, Shortbow, 20 Arrows, Gaming Set (same as above), Healer's Kit, Quiver, Traveler's Clothes, 14 GP; or (B) 50 GP",
  "benefits": [
   "Ability Scores: Strength, Dexterity, Constitution",
   "Equipment: *Choose A or B:* (A) Spear, Shortbow, 20 Arrows, Gaming Set (same as above), Healer's Kit, Quiver, Traveler's Clothes, 14 GP; or (B) 50 GP",
   "Feat: Savage Attacker",
   "Skill Proficiencies: Athletics and Intimidation",
   "Tool Proficiency: Choose one kind of Gaming Set"
  ],
  "src": "System Reference Document 5.2"
 }
}
```


### `feat` – Feats (17 in core)

`category`: `origin` / `general` / `fighting` / `epic`; optional `asi` = abilities the feat can increase.

Fields: `name`, `desc`, `category`, `src`, `pre`, `asi`, `asiPoints`

```json
{
 "type": "feat",
 "key": "alert",
 "name": "Alert",
 "data": {
  "name": "Alert",
  "desc": "You gain the following benefits.\nWhen you roll Initiative, you can add your Proficiency Bonus to the roll.\nImmediately after you roll Initiative, you can swap your Initiative with the Initiative of one willing ally in the same combat. You can't make this swap if you or the ally has the Incapacitated…",
  "category": "origin",
  "src": "System Reference Document 5.2"
 }
}
```


### `class` – Classes (12 in core)

`hd` Hit Die (`d6`–`d12`), `features` = `[level, "features"]`, `prepared` (per level), `cantrips` = `[[level, count]]`, `start` = starting proficiencies and equipment, `featureText` = descriptions.

Fields: `name`, `hd`, `sp`, `saves`, `features`, `start`, `featureText`, `src`, `slots`, `prepared`, `cantrips`

```json
{
 "type": "class",
 "key": "wizard",
 "name": "Wizard",
 "data": {
  "name": "Wizard",
  "hd": "d6",
  "sp": "INT",
  "saves": [
   "int",
   "wis"
  ],
  "slots": true,
  "features": [
   [
    1,
    "Spellcasting, Ritual Adept, Arcane Recovery"
   ],
   [
    2,
    "Scholar"
   ],
   [
    3,
    "Subclass"
   ],
   [
    4,
    "Ability Score Improvement"
   ],
   [
    5,
    "Memorize Spell"
   ],
   [
    6,
    "Subclass feature"
   ],
   "…"
  ],
  "start": {
   "skills": 2,
   "list": [
    "Arcana",
    "History",
    "Insight",
    "Investigation",
    "Medicine",
    "Nature",
    "Religion"
   ],
   "weapons": [
    "simple"
   ],
   "armor": [],
   "tools": "",
   "equip": [
    "2 Daggers, Arcane Focus (Quarterstaff), Robe, Spellbook, Scholar's Pack, 5 GP",
    "55 GP"
   ],
   "expertise": [
    [
     2,
     1
    ]
   ]
  },
  "prepared": [
   4,
   5,
   6,
   7,
   9,
   10,
   "…"
  ],
  "cantrips": [
   [
    1,
    3
   ],
   [
    4,
    4
   ],
   [
    10,
    5
   ]
  ],
  "featureText": {
   "Ability Score Improvement": "…",
   "Arcane Recovery": "…",
   "Epic Boon": "…",
   "Memorize Spell": "…"
  },
  "src": "System Reference Document 5.2"
 }
}
```


### `subclass` – Subclasses (12 in core)

`class` must match a class name (e.g. `"Fighter"`), `features` = `[level, "name", "description"]`, optional `spells` = always-prepared spells by level.

Fields: `name`, `class`, `desc`, `features`, `src`, `spells`

```json
{
 "type": "subclass",
 "key": "champion",
 "name": "Champion",
 "data": {
  "name": "Champion",
  "class": "Fighter",
  "desc": "Improved Critical, Remarkable Athlete, Additional Fighting Style, Heroic Warrior, Superior Critical, Survivor",
  "features": [
   [
    3,
    "Improved Critical",
    "Your attack rolls with weapons and Unarmed Strikes can score a Critical Hit on a roll of 19 or 20 on the d20."
   ],
   [
    3,
    "Remarkable Athlete",
    "Thanks to your athleticism, you have Advantage on Initiative rolls and Strength (Athletics) checks."
   ],
   [
    7,
    "Additional Fighting Style",
    "You gain another Fighting Style feat of your choice."
   ],
   [
    10,
    "Heroic Warrior",
    "The thrill of battle drives you toward victory. During combat, you can give yourself Heroic Inspiration whenever you start your turn without it."
   ],
   [
    15,
    "Superior Critical",
    "Your attack rolls with weapons and Unarmed Strikes can now score a Critical Hit on a roll of 18–20 on the d20."
   ],
   [
    18,
    "Survivor",
    "You attain the pinnacle of resilience in battle, giving you these benefits.\n\n**Defy Death**. You have Advantage on Death Saving Throws. Moreover, when you roll 18–20 on a Death Saving Throw, you gain the benefit of rolling a 20 on it.\n\n**Heroic Rally**. At the start of each of your turns, you regain Hit Points equal to 5 plus your Constitution modifier if you are Bloodied and have at least 1 Hit Point."
   ]
  ],
  "src": "System Reference Document 5.2"
 }
}
```


### `class_option` – Class options (invocations, metamagic, …) (37 in core)

Fields: `name`, `desc`, `group`, `groupTitle`, `src`, `pre`, `cost`

```json
{
 "type": "class_option",
 "key": "agonizing-blast",
 "name": "Agonizing Blast",
 "data": {
  "name": "Agonizing Blast",
  "desc": "Choose one of your known Warlock cantrips that deals damage. You can add your Charisma modifier to that spell's damage rolls.\n\n**Repeatable.** You can gain this invocation more than once. Each time you do so, choose a different eligible cantrip.",
  "pre": "Level 2+ Warlock, a Warlock Cantrip That Deals Damage",
  "group": "invocations",
  "groupTitle": "Eldritch Invocations (Warlock)",
  "src": "System Reference Document 5.2"
 }
}
```


### `magic_item` – Magic items (253 in core)

Short keys: `n` name, `t` type, `r` rarity (Common…Legendary/Artifact), `a` attunement, `d` description, `w` weight, `fx` bonuses applied by the sheet (`ac`, `save`, `atk`, `spellAtk`, `spellDc`, `abil`, …), `ch` charges, `base` weapon/armor it applies to, `variants`.

Fields: `n`, `t`, `r`, `a`, `d`, `fx`, `src`, `w`, `base`, `variants`, `ch`, `cons`

```json
{
 "type": "magic_item",
 "key": "weapon-1",
 "name": "Weapon +1",
 "data": {
  "n": "Weapon +1",
  "t": "Weapon",
  "r": "Uncommon",
  "a": false,
  "d": "You have a bonus to attack rolls and damage rolls made with this magic weapon. The bonus is determined by the weapon's rarity.",
  "base": "weapon",
  "variants": [
   "Battleaxe (+1)",
   "Blowgun (+1)",
   "Club (+1)",
   "Dagger (+1)",
   "Dart (+1)",
   "Flail (+1)",
   "…"
  ],
  "fx": {
   "atk": 1
  },
  "src": "System Reference Document 5.2"
 }
}
```


### `creature` – Creatures (331 in core)

`stats` = [STR, DEX, CON, INT, WIS, CHA], `cr` as text (`"1/2"`, `"5"`). `actions` is a compact line the sheet parses for automatic attacks: `"Multiattack: 2× · Bite +4, 1d6+2 P"`; `senses` may contain `Resist …`, `Immune …`, `Vuln. …`. `text` holds the full stat block (Markdown).

Fields: `name`, `type`, `cr`, `ac`, `hp`, `speed`, `stats`, `alignment`, `xp`, `src`, `text`, `actions`, `senses`, `languages`

```json
{
 "type": "creature",
 "key": "goblin-warrior",
 "name": "Goblin Warrior",
 "data": {
  "name": "Goblin Warrior",
  "type": "Small Fey",
  "cr": "1/4",
  "ac": 15,
  "hp": "10 (3d6)",
  "speed": "30 ft",
  "stats": [
   8,
   15,
   10,
   10,
   8,
   8
  ],
  "senses": "Darkvision 60 ft",
  "actions": "Scimitar +4, 1d6+2 S · Shortbow +4, 1d6+2 P",
  "alignment": "chaotic neutral",
  "xp": 50,
  "languages": "Common, Goblin",
  "text": "**Actions**\n\n***Scimitar.*** Melee Attack Roll: +4, reach 5 ft. 5 (1d6 + 2) Slashing damage, plus 2 (1d4) Slashing damage if the attack roll had Advantage.\n\n***Shortbow.*** Ranged Attack Roll: +4, range 80/320 ft. 5 (1d6 + 2) Piercing damage, plus 2 (1d4) Piercing damage if the attack roll had Advan…",
  "src": "System Reference Document 5.2"
 }
}
```


### `language` – Languages (18 in core)

Fields: `name`, `rarity`, `desc`, `src`

```json
{
 "type": "language",
 "key": "draconic",
 "name": "Draconic",
 "data": {
  "name": "Draconic",
  "rarity": "rare",
  "desc": "Typical speakers include dragons and dragonborn.",
  "src": "5e Core Concepts"
 }
}
```


### `condition` – Conditions (15 in core)

Fields: `name`, `desc`, `src`

```json
{
 "type": "condition",
 "key": "prone",
 "name": "Prone",
 "data": {
  "name": "Prone",
  "desc": "*A prone creature’s only movement option is to crawl (every 1 foot of movement while crawling costs 1 extra foot) until it stands up. \n\n* Standing up requires half a creature’s movement. \n\n* A prone creature makes melee attack rolls with disadvantage.\n\n* An attack roll against a prone creature is ma…",
  "src": "5e Core Concepts"
 }
}
```


### `bastion_facility` – Bastion facilities (0 in core)

Not included in the open edition (bastions are not in the SRD); you can add your own: `{ "name", "level", "order", "desc", "prereq" }`.


### `trinket` – Trinkets (100 in core)

Fields: `roll`, `text`, `src`

```json
{
 "type": "trinket",
 "key": "trinket-18",
 "name": "Trinket 18",
 "data": {
  "roll": 18,
  "text": "A small mirror whose reflection lags a moment behind",
  "src": "D&D 2024 app (original content)"
 }
}
```
