#!/usr/bin/env python3
"""Build the app's game content from Open5e data (open licences only).

    python3 tools/open5e/fetch.py  CACHE_DIR          # download Open5e API v2 (once)
    python3 tools/open5e/build_content.py CACHE_DIR   # -> seed/content.json + seed/packs/*.json

Core content (seed/content.json) = System Reference Document 5.2.1 (CC-BY-4.0) + Open5e
"Core Concepts" (CC-BY-4.0) + content written for this app. Third-party open content
(OGL 1.0a / CC-BY-4.0) goes to seed/packs/<document>.json and is loaded only when enabled
in seed/packs/enabled.txt. Credits for every source are written to seed/SOURCES.md.

tools/open5e/mechanics.json holds app-specific automation (bonuses, choices, dice) keyed
by item name; it is merged on top of the converted data.
"""
import json, re, sys, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE = pathlib.Path(__file__).resolve().parent
if len(sys.argv) != 2: sys.exit(__doc__)
CACHE = pathlib.Path(sys.argv[1])

def load(ep): return json.loads((CACHE / f'{ep}.json').read_text())
def doc(x): d = x.get('document'); return d['key'] if isinstance(d, dict) else d
def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", '')).strip('-')[:80] or 'item'
def clean(t):
    t = (t or '').replace('\r', '').strip()
    t = re.sub(r'\n{3,}', '\n\n', t)
    return t
def ft(s): return re.sub(r'\bfeet\b', 'ft', s or '').replace('foot', 'ft')
CAP = lambda s: s[:1].upper() + s[1:] if s else s

MECH = json.loads((HERE / 'mechanics.json').read_text()) if (HERE / 'mechanics.json').exists() else {}
def mech(t, name): return MECH.get(t, {}).get(name.lower(), {})

CORE_DOCS = {'srd-2024', 'core'}
PACK_DOCS = {   # 5e-compatible third-party documents (a5e = different rules system, srd-2014 = superseded)
    'tob-2023', 'tob2', 'tob3', 'ccdx', 'bfrd',            # bestiaries
    'deepm', 'deepmx', 'toh', 'kp', 'wz', 'spells-that-dont-suck', 'open5e', 'tdcs',
    'vom',                                                  # Vault of Magic
}
DOCS = {d['key']: d for d in load('documents')}

out = collections.defaultdict(list)          # document key -> items
def add(dockey, type_, name, data, key=None):
    data = {k: v for k, v in data.items() if v is not None and v != ''}
    data['src'] = DOCS[dockey]['name'] if dockey in DOCS else dockey
    out['core' if dockey in CORE_DOCS or dockey == 'app' else dockey].append(
        {'type': type_, 'key': key or slug(name), 'name': name, 'data': data})

def want(x): return doc(x) in CORE_DOCS or doc(x) in PACK_DOCS

# ── spells ────────────────────────────────────────────────────────
TIME = {'action': 'Action', 'bonus-action': 'Bonus Action', 'reaction': 'Reaction', '1minute': '1 minute',
        '10minutes': '10 minutes', '1hour': '1 hour', '8hours': '8 hours', '12hours': '12 hours', '24hours': '24 hours'}
def dice_of(s):
    if not s.get('damage_roll'): return None
    d = {'d': s['damage_roll'].replace(' ', '')}
    if s.get('damage_types'): d['t'] = '/'.join(CAP(t) for t in s['damage_types'])
    m = re.search(r'increases by (\d+d\d+)', s.get('higher_level') or '')
    if m and s['level'] > 0: d['up'] = m.group(1)
    if s.get('saving_throw_ability'): d['save'] = s['saving_throw_ability'][:3]
    if s.get('attack_roll'): d['attack'] = True
    return d
for s in load('spells'):
    if not want(s): continue
    comp = [c for c, on in (('V', s.get('verbal')), ('S', s.get('somatic')), ('M', s.get('material'))) if on]
    comps = ', '.join(comp) + (f" ({s['material_specified']})" if s.get('material') and s.get('material_specified') else '')
    t = TIME.get(s.get('casting_time'), CAP((s.get('casting_time') or '').replace('-', ' ')))
    if s.get('casting_time') == 'reaction' and s.get('reaction_condition'): t += ', ' + s['reaction_condition']
    data = {'id': slug(s['name']), 'name': s['name'], 'level': s['level'], 'school': (s.get('school') or {}).get('name', ''),
            'time': t, 'range': ft(s.get('range_text') or ''), 'components': comps, 'duration': CAP(s.get('duration') or ''),
            'concentration': bool(s.get('concentration')), 'ritual': bool(s.get('ritual')),
            'classes': [c['name'] for c in s.get('classes') or []], 'desc': clean(s.get('desc')),
            'upcast': clean(s.get('higher_level')), 'dice': dice_of(s)}
    data.update(mech('spell', s['name']))
    add(doc(s), 'spell', s['name'], data)

# ── creatures ────────────────────────────────────────────────────
def cr_text(c):
    v = c.get('challenge_rating')
    if v is None: return c.get('challenge_rating_text') or '0'
    return {0.125: '1/8', 0.25: '1/4', 0.5: '1/2'}.get(v, str(int(v)) if float(v).is_integer() else str(v))
DT = {'bludgeoning': 'B', 'piercing': 'P', 'slashing': 'S'}
NUMW = {'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6}
def attack_str(a, name, desc=''):
    if not (a.get('damage_die_count') and a.get('damage_die_type')) and not a.get('damage_bonus'): return None
    dmg = f"{a['damage_die_count']}{(a.get('damage_die_type') or 'd1').lower()}" if a.get('damage_die_count') and a.get('damage_die_type') else ''
    if a.get('damage_bonus'): dmg += f"{'+' if a['damage_bonus'] > 0 else '-'}{abs(a['damage_bonus'])}" if dmg else str(a['damage_bonus'])
    t = (a.get('damage_type') or {}).get('key', '') if isinstance(a.get('damage_type'), dict) else ''
    if not t:
        m = re.search(r'\)\s+(\w+) damage', desc or '')
        t = m.group(1).lower() if m else ''
    s = f"{name} +{a.get('to_hit_mod') or 0}, {dmg}"
    if t in DT: s += ' ' + DT[t]
    elif t: s += ' ' + CAP(t)
    if a.get('extra_damage_die_count') and a.get('extra_damage_die_type'):
        et = (a.get('extra_damage_type') or {}).get('name', '')
        s += f" + {a['extra_damage_die_count']}{a['extra_damage_die_type'].lower()} {et}"
    return s
ATK_TXT = re.compile(r'Attack(?: Roll)?:\s*\+(\d+)(?:\s*to hit)?.{0,160}?(?:Hit:\s*)?(?:\d+\s*\((\d+d\d+)\s*(?:([+\u2212-])\s*(\d+))?\)|(\d+))\s+(\w+)\s+damage', re.I | re.S)
def attack_from_text(name, desc):
    """'Melee Attack Roll: +4, reach 5 ft. 5 (1d6 + 2) Slashing damage' / '…+8 to hit, 10 ft., one target, 18 (3d8+5) slashing damage' / '… 1 Piercing damage'"""
    m = ATK_TXT.search(desc or '')
    if not m: return None
    bonus, dice, sign, add, flat, typ = m.groups()
    dmg = dice + (f"{'-' if sign in ('-', '\u2212') else '+'}{add}" if add else '') if dice else flat
    t = typ.lower()
    return f"{name} +{bonus}, {dmg} " + (DT[t] if t in DT else CAP(t))
def speed_str(c):
    sp = c.get('speed') or {}
    parts = [f"{sp.get('walk', 0)} ft"]
    for k in ('fly', 'swim', 'climb', 'burrow'):
        if sp.get(k): parts.append(f"{CAP(k)} {sp[k]} ft" + (' (hover)' if k == 'fly' and sp.get('hover') else ''))
    return ', '.join(parts)
for c in load('creatures'):
    if not want(c): continue
    ab = c.get('ability_scores') or {}
    stats = [ab.get(k, 10) for k in ('strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')]
    sens = []
    for k in ('blindsight', 'darkvision', 'tremorsense', 'truesight'):
        if c.get(f'{k}_range'): sens.append(f"{CAP(k)} {c[f'{k}_range']} ft")
    ri = c.get('resistances_and_immunities') or {}
    for lab, k in (('Resist', 'damage_resistances'), ('Immune', 'damage_immunities'), ('Vuln.', 'damage_vulnerabilities')):
        v = [x['name'] if isinstance(x, dict) else str(x) for x in ri.get(k) or []]
        if v: sens.append(f"{lab} {', '.join(CAP(x) for x in v)}")
    acts, full = [], []
    for t in sorted(c.get('traits') or [], key=lambda x: x.get('order') or 0):
        full.append(f"***{t['name']}.*** {clean(t.get('desc'))}")
    by_type = collections.defaultdict(list)
    for a in sorted(c.get('actions') or [], key=lambda x: x.get('order_in_statblock') or 0): by_type[a.get('action_type') or 'ACTION'].append(a)
    for a in by_type.get('ACTION', []):
        if a['name'].lower().startswith('multiattack'):
            m = re.search(r'\b(two|three|four|five|six)\b', (a.get('desc') or '').lower())
            if m: acts.insert(0, f"Multiattack: {NUMW[m.group(1)]}×")
            continue
        strs = [attack_str(x, a['name'], a.get('desc')) for x in a.get('attacks') or []]
        strs = [s for s in strs if s] or [s for s in [attack_from_text(a['name'], a.get('desc'))] if s]
        acts.extend(strs[:1] or [a['name']])
    for typ, title in (('ACTION', 'Actions'), ('BONUS_ACTION', 'Bonus Actions'), ('REACTION', 'Reactions'), ('LEGENDARY_ACTION', 'Legendary Actions')):
        if by_type.get(typ):
            full.append(f"**{title}**")
            full += [f"***{a['name']}.*** {clean(a.get('desc'))}" for a in by_type[typ]]
    size = (c.get('size') or {}).get('name', ''); typ = (c.get('type') or {}).get('name', '')
    data = {'name': c['name'], 'type': f"{size} {typ}".strip() + (f" ({c['subcategory']})" if c.get('subcategory') else ''),
            'cr': cr_text(c), 'ac': c.get('armor_class') or 10,
            'hp': f"{c.get('hit_points')} ({c['hit_dice'].replace(' ', '')})" if c.get('hit_dice') else str(c.get('hit_points') or 1),
            'speed': speed_str(c), 'stats': stats, 'senses': ' · '.join(sens), 'actions': ' · '.join(acts),
            'alignment': c.get('alignment'), 'xp': c.get('experience_points'),
            'languages': (c.get('languages') or {}).get('as_string'), 'text': '\n\n'.join(full)}
    data.update(mech('creature', c['name']))
    add(doc(c), 'creature', c['name'], data)

# ── magic items (Open5e lists every weapon/armor variant – collapse identical ones) ──
TYPE = {'Wondrous Item': 'Wondrous', 'Weapon': 'Weapon', 'Armor': 'Armor', 'Potion': 'Potion', 'Ring': 'Ring', 'Rod': 'Rod',
        'Scroll': 'Scroll', 'Staff': 'Staff', 'Wand': 'Wand', 'Shield': 'Shield', 'Ammunition': 'Weapon'}
groups = collections.defaultdict(list)
for m in load('magicitems'):
    if not want(m): continue
    key = (doc(m), re.sub(r'\b(this|the) (magic )?\w+\b', '', (m.get('desc') or '')[:400]), (m.get('rarity') or {}).get('name'))
    groups[key].append(m)
def group_name(ms):
    names = [m['name'] for m in ms]
    if len(names) == 1: return names[0], None
    cat = (ms[0].get('category') or {}).get('name', 'Weapon')
    word = 'Shield' if all('Shield' in n for n in names) else ('Armor' if cat == 'Armor' else 'Weapon' if cat == 'Weapon' else cat)
    if all(re.fullmatch(r'.+ \(\+\d\)', n) for n in names):
        if all(n.startswith('Ammunition') for n in names): word = 'Ammunition'
        return f"{word} {re.search(r'\+\d', names[0]).group(0)}", word.lower()
    bases = {re.sub(r'\s*\(.*?\)', '', n) for n in names}
    if len(bases) == 1: return bases.pop(), word.lower()
    def common(lists):
        res = []
        for ws in zip(*lists):
            if len(set(ws)) == 1: res.append(ws[0])
            else: break
        return res
    pre = common([n.split() for n in names]); suf = common([n.split()[::-1] for n in names])[::-1]
    if suf and suf[0] == 'of': suf = [word] + suf                       # "Glaive of Sharpness" -> "Weapon of Sharpness"
    elif len(suf) == 1 and suf[0] in ('Armor', 'Mail', 'Plate', 'Shirt'): suf = []
    p = ' '.join(pre + ([w for w in suf if w not in pre] if pre and pre[-1] == 'of' else ([] if pre else suf)))
    if not p: return names[0], None
    if pre and pre[-1] == 'of' and not suf: p = names[0]
    if len(p.split()) == 1 and not p.endswith(('Armor', 'Shield')): p = f"{p} {word}"
    return p, word.lower()
seen = set()
for (dk, _, _), ms in groups.items():
    name, base = group_name(ms)
    if (dk, name) in seen: continue
    seen.add((dk, name))
    m = ms[0]
    att = m.get('attunement_detail') or bool(m.get('requires_attunement'))
    data = {'n': name, 't': TYPE.get((m.get('category') or {}).get('name'), (m.get('category') or {}).get('name', 'Wondrous')),
            'r': (m.get('rarity') or {}).get('name', 'Common'), 'a': att, 'd': clean(m.get('desc')),
            'w': float(m['weight']) if len(ms) == 1 and m.get('weight') and float(m['weight']) else None, 'base': base,
            'variants': [x['name'] for x in ms] if len(ms) > 1 else None, 'fx': {}}
    data.update(mech('magic_item', name))
    add(dk, 'magic_item', name, data)

# ── feats ────────────────────────────────────────────────────────
FCAT = {'General': 'general', 'Origin': 'origin', 'Fighting Style': 'fighting', 'Epic Boon': 'epic'}
for f in load('feats'):
    if not want(f): continue
    desc = clean('\n'.join(filter(None, [f.get('desc')] + [b.get('desc') for b in f.get('benefits') or []])))
    data = {'name': f['name'], 'desc': desc, 'category': FCAT.get(f.get('type'), 'general'), 'pre': f.get('prerequisite')}
    data.update(mech('feat', f['name']))
    add(doc(f), 'feat', f['name'], data)

# ── species ──────────────────────────────────────────────────────
for s in load('species'):
    if not want(s) or s.get('is_subspecies'): continue
    tr = sorted(s.get('traits') or [], key=lambda x: x.get('order') or 0)
    size = next((t['desc'] for t in tr if t.get('type') == 'SIZE'), 'Medium')
    speed = next((t['desc'] for t in tr if t.get('type') == 'SPEED'), '30')
    dv = re.search(r'Darkvision with a range of (\d+)', ' '.join(t['desc'] for t in tr))
    data = {'name': s['name'], 'size': re.sub(r'\s*\(.*', '', size).strip(), 'speed': int(re.search(r'\d+', speed).group(0)) if re.search(r'\d+', speed) else 30,
            'darkvision': int(dv.group(1)) if dv else 0,
            'traits': [f"{t['name']}: {clean(t['desc'])}" for t in tr if t.get('type') not in ('SIZE', 'SPEED')],
            'desc': clean(s.get('desc'))}
    data.update(mech('species', s['name']))
    add(doc(s), 'species', s['name'], data)

# ── backgrounds ──────────────────────────────────────────────────
AB = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
for b in load('backgrounds'):
    if not want(b): continue
    ben = {x.get('type'): clean(x.get('desc')) for x in b.get('benefits') or []}
    data = {'name': b['name'], 'desc': clean(b.get('desc')),
            'abilities': [AB[w] for w in re.findall(r'[A-Za-z]+', ben.get('ability_score', '').lower()) if w in AB],
            'feat': re.sub(r'\s*\(.*', '', ben.get('feat', '')).strip(),
            'skills': [x.strip() for x in re.split(r',| and ', ben.get('skill_proficiency', '')) if x.strip()],
            'tool': ben.get('tool_proficiency'), 'equip': ben.get('equipment'),
            'benefits': [f"{x['name']}: {clean(x.get('desc'))}" for x in b.get('benefits') or []]}
    data.update(mech('background', b['name']))
    add(doc(b), 'background', b['name'], data)

# ── weapons, armor, gear (SRD 2024 only) ─────────────────────────
for w in load('weapons'):
    if doc(w) != 'srd-2024': continue
    props, mastery = [], None
    for p in w.get('properties') or []:
        pr = p['property']
        if pr.get('type') == 'Mastery': mastery = pr['name']; continue
        props.append(pr['name'] + (f" ({p['detail']})" if p.get('detail') else ''))
    data = {'name': w['name'], 'type': ('Simple' if w.get('is_simple') else 'Martial') + (' Ranged' if w.get('range') else ' Melee'),
            'dmg': w.get('damage_dice') or '1', 'dmgType': (w.get('damage_type') or {}).get('name', ''), 'props': props, 'mastery': mastery}
    data.update(mech('weapon', w['name']))
    add('srd-2024', 'weapon', w['name'], data)
for a in load('armor'):
    if doc(a) != 'srd-2024': continue
    mode = a.get('category') or 'light'
    data = {'name': a['name'], 'mode': mode, 'base': a.get('ac_base') or 0,
            'dexCap': None if mode == 'light' else (a.get('ac_cap_dexmod') if a.get('ac_add_dexmod') else 0),
            'str': a.get('strength_score_required') or 0, 'stealthDis': bool(a.get('grants_stealth_disadvantage'))}
    data.update(mech('armor', a['name']))
    add('srd-2024', 'armor', a['name'], data)
GCAT = {'Adventuring Gear': 'Gear', 'Tools': 'Tool', 'Tool': 'Tool', 'Spellcasting Focus': 'Focus', 'Arcane Focus': 'Focus',
        'Druidic Focus': 'Focus', 'Holy Symbol': 'Focus', 'Equipment Pack': 'Pack', 'Ammunition': 'Ammunition', 'Musical Instrument': 'Tool',
        "Artisan's Tools": 'Tool', 'Gaming Set': 'Tool', 'Kit': 'Tool'}
for g in load('items'):
    if doc(g) != 'srd-2024': continue
    cat = (g.get('category') or {}).get('name', 'Gear')
    if cat in ('Weapon', 'Armor', 'Shield') or g.get('weapon') or g.get('armor'): continue
    cost = g.get('cost')
    data = {'name': g['name'], 'weight': float(g['weight']) if g.get('weight') else 0,
            'cost': (f"{float(cost):g} GP" if cost and float(cost) >= 1 else f"{round(float(cost) * 10):g} SP" if cost and float(cost) >= 0.1 else f"{round(float(cost) * 100):g} CP" if cost and float(cost) else ''),
            'category': GCAT.get(cat, 'Gear'), 'desc': clean(g.get('desc'))}
    data.update(mech('gear', g['name']))
    add('srd-2024', 'gear', g['name'], data)

# ── conditions, languages (Open5e Core Concepts, CC-BY-4.0) ──────
for c in load('conditions'):
    if doc(c) != 'core': continue
    add('core', 'condition', c['name'], {'name': c['name'], 'desc': clean('\n'.join(d.get('desc', '') for d in c.get('descriptions') or []))})
for l in load('languages'):
    if doc(l) != 'core': continue
    add('core', 'language', l['name'], {'name': l['name'], 'rarity': 'rare' if l.get('is_exotic') else 'standard', 'desc': clean(l.get('desc'))})

# ── classes, subclasses, class options (SRD 2024) ────────────────
classes = {c['name']: c for c in load('classes') if doc(c) == 'srd-2024'}
def option_list(md):
    res = []
    for blk in re.split(r'\n### ', '\n' + md)[1:]:
        title, _, body = blk.partition('\n')
        pre = re.search(r'\*Prerequisite: ([^*]+)\*', body); cost = re.search(r'\*Cost: ([^*]+)\*', body)
        body = re.sub(r'^\s*\*(Prerequisite|Cost): [^*]+\*\s*', '', body.strip())
        cn = re.search(r'\d+', cost.group(1)) if cost else None
        res.append({'name': title.strip(), 'desc': clean(body), 'pre': pre.group(1).strip() if pre else None, 'cost': int(cn.group(0)) if cn else None})
    return res
for cname, c in classes.items():
    if c.get('subclass_of'):
        feats = sorted([(min(g['level'] for g in f['gained_at']), f['name'], clean(f.get('desc'))) for f in c['features'] if f.get('gained_at')])
        data = {'name': cname, 'class': c['subclass_of']['name'], 'desc': ', '.join(n for _, n, _ in feats), 'features': [list(x) for x in feats]}
        data.update(mech('subclass', cname))
        add('srd-2024', 'subclass', cname, data)
        continue
    for f in c['features']:
        if f['feature_type'] != 'CLASS_FEATURE_OPTION_LIST': continue
        group = {'Warlock': 'invocations', 'Sorcerer': 'metamagic'}.get(cname, slug(f['name']))
        title = {'invocations': 'Eldritch Invocations (Warlock)', 'metamagic': 'Metamagic (Sorcerer)'}.get(group, f['name'])
        for o in option_list(f['desc']):
            data = dict(o, group=group, groupTitle=title); data.update(mech('class_option', o['name']))
            add('srd-2024', 'class_option', o['name'], data)
# class progression tables are kept from mechanics.json (same facts as the SRD class tables),
# with the SRD feature descriptions attached for tooltips
for cname, base in MECH.get('class', {}).items():
    c = classes.get(base['name'])
    if not c: continue
    data = dict(base)
    data['featureText'] = {f['name']: clean(f.get('desc')) for f in c['features'] if f['feature_type'] == 'CLASS_LEVEL_FEATURE' and f.get('desc')}
    data['desc'] = clean(c.get('desc'))
    add('srd-2024', 'class', base['name'], data)

# ── content written for this app (trinkets, …) ───────────────────
app_own = HERE / 'app_content.json'
if app_own.exists():
    for it in json.loads(app_own.read_text())['items']:
        it['data']['src'] = 'D&D 2024 app (original content)'
        out['core'].append(it)

# ── icons (game-icons.net, CC BY 3.0) – default pictures; an uploaded picture replaces them ──
ICONS = json.loads((HERE / 'icons.json').read_text())
ICON_USED = set()
def icon_path(name):
    ICON_USED.add(name); return '/content-icons/' + name.replace('/', '--') + '.svg'
def pick_icon(t, d):
    if t == 'class': n = ICONS['class'].get(d.get('name'))
    elif t == 'species': n = ICONS['species'].get(d.get('name'), ICONS['species']['_default'])
    elif t == 'subclass': n = next((v for k, v in ICONS['subclass'].items() if k in d.get('name', '')), ICONS['class'].get(d.get('class')))
    elif t == 'spell':
        dmg = ((d.get('dice') or {}).get('t') or '').split('/')[0].lower()
        heal = re.search(r'\bregains? (a number of )?hit points|\bheal', d.get('desc', ''), re.I) and not dmg
        n = ICONS['spell_damage'].get('healing' if heal else dmg) or ICONS['spell_school'].get((d.get('school') or '').lower(), ICONS['spell_school']['_default'])
    elif t == 'creature':
        nm = d.get('name', '').lower()
        n = next((v for k, v in ICONS['creature_name'].items() if re.search(r'\b' + k + r's?\b', nm)), None)
        if not n:
            ty = (d.get('type') or '').lower()
            n = next((v for k, v in ICONS['creature_type'].items() if k in ty), ICONS['creature_type']['_default'])
    else: return None
    return icon_path(n) if n else None
for items in [out['core']] + [v for k, v in out.items() if k != 'core']:
    for it in items:
        if it['data'].get('img'): continue
        ip = pick_icon(it['type'], it['data'])
        if ip: it['data']['img'] = ip

# ── write ───────────────────────────────────────────────────────
def dedupe(items):
    seen, res = {}, []
    for it in items:
        k = (it['type'], it['key'])
        if k in seen:
            n = 2
            while (it['type'], f"{it['key']}-{n}") in seen: n += 1
            it['key'] = f"{it['key']}-{n}"
        seen[(it['type'], it['key'])] = 1; res.append(it)
    return res
seed = ROOT / 'seed'; (seed / 'packs').mkdir(exist_ok=True)
core = dedupe(out.pop('core'))
(seed / 'content.json').write_text(json.dumps({'source': 'SRD 5.2.1 (CC-BY-4.0) via Open5e + Open5e Core Concepts (CC-BY-4.0) + original app content', 'version': 2, 'items': core}, ensure_ascii=False, separators=(',', ':')) + '\n')
summary = [('core', 'seed/content.json', collections.Counter(i['type'] for i in core))]
for dk, items in sorted(out.items()):
    items = dedupe(items)
    (seed / 'packs' / f'{dk}.json').write_text(json.dumps({'source': DOCS[dk]['name'], 'document': dk, 'version': 2, 'items': items}, ensure_ascii=False, separators=(',', ':')) + '\n')
    summary.append((dk, f'seed/packs/{dk}.json', collections.Counter(i['type'] for i in items)))

# credits
NOTICE15 = {   # OGL 1.0a Section 15 copyright notices (from Open5e v1 documents)
    'tob-2023': 'Tome of Beasts. 2023 Open Design LLC. All rights reserved.',
    'tob2': 'Tome of Beasts 2. Copyright 2020 Open Design LLC; Authors Wolfgang Baur, Celeste Conowitch, Darrin Drader, James Introcaso, Philip Larwood, Jeff Lee, Kelly Pawlik, Brian Suskind, Mike Welham.',
    'tob3': 'Tome of Beasts 3. ©2022 Open Design LLC. All rights reserved.',
    'ccdx': 'Creature Codex. © 2018 Open Design LLC; Authors Wolfgang Baur, Dan Dillon, Richard Green, James Haeck, Chris Harris, Jeremy Hochhalter, James Introcaso, Chris Lockey, Shawn Merwin, and Jon Sawatsky.',
    'deepm': 'Deep Magic for 5th Edition © 2020 Open Design LLC; Authors: Dan Dillon, Chris Harris, and Jeff Lee.',
    'deepmx': 'Deep Magic Extended © Open Design LLC',
    'kp': 'Kobold Press Compilation © Open Design LLC',
    'wz': 'Warlock Archives © Open Design LLC',
    'vom': 'Vault of Magic. Copyright 2021 Open Design LLC; Authors Phillip Larwood, Jeff Lee, and Christopher Lockey.',
    'toh': 'Tome of Heroes. Copyright 2022, Open Design; Authors Kelly Pawlik, Ben Mcfarland, and Briand Suskind.',
    'tdcs': 'Critical Role: Tal’Dorei Campaign Setting is ©2017 Green Ronin Publishing, LLC. All rights reserved.',
    'open5e': 'Open5e.com Copyright 2019.',
}
OTHER = {
    'srd-2024': 'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
    'core': 'Open5e "5e Core Concepts" (conditions, languages), based on the System Reference Document by Wizards of the Coast; licensed under CC-BY-4.0 by Open5e.',
    'bfrd': 'ORC NOTICE: This product is licensed under the ORC License, located at the Library of Congress at TX 9-307-067, and available online at various locations including koboldpress.com/orclicense and others. All warranties are disclaimed as set forth therein. Black Flag Reference Document © Open Design LLC d/b/a Kobold Press.',
    'spells-that-dont-suck': 'Spells That Don\'t Suck by Ben Somers / somanyrobots and Omega Ankh, licensed under CC-BY-4.0 (https://www.somanyrobots.com).',
}
lines = ['# Content sources and credits', '',
         'Game content in this repository comes from the following openly licensed sources, retrieved through the',
         '[Open5e](https://open5e.com) API ([open5e-api](https://github.com/open5e/open5e-api)). Huge thanks to the Open5e',
         'project and to every publisher who released their work under an open licence.',
         '', 'Third-party packs are optional – see `seed/packs/enabled.txt`. The full Open Game License text with its',
         'Section 15 is in [`LICENSE-OGL.txt`](../LICENSE-OGL.txt).', '']
used = ['srd-2024', 'core'] + sorted(out)
for dk in used:
    d = DOCS[dk]
    lic = 'ORC License' if dk == 'bfrd' else ', '.join(l['name'] if isinstance(l, dict) else str(l) for l in d.get('licenses') or [])
    cnt = collections.Counter(i['type'] for i in (core if dk in CORE_DOCS else out[dk]) if dk not in CORE_DOCS or i['data'].get('src') == d['name'])
    lines += [f"## {d['name']}", '', f"* Publisher: {(d.get('publisher') or {}).get('name', '')}", f"* Licence: {lic}"]
    if d.get('author'): lines.append(f"* Author(s): {d['author']}")
    lines += [f"* Link: {d.get('permalink') or ''}",
              f"* In this app: {'seed/content.json' if dk in CORE_DOCS else f'seed/packs/{dk}.json'} – " + ', '.join(f"{v} {k.replace('_', ' ')}" for k, v in sorted(cnt.items()))]
    note = NOTICE15.get(dk) or OTHER.get(dk)
    if note: lines += ['', '> ' + note]
    lines.append('')
ICON_AUTHORS = {'lorc': 'Lorc', 'delapouite': 'Delapouite', 'faithtoken': 'Faithtoken', 'sbed': 'Sbed', 'skoll': 'Skoll', 'darkzaitzev': 'DarkZaitzev', 'carl-olsen': 'Carl Olsen', 'caro-asercion': 'Caro Asercion'}
lines += ['## Icons – game-icons.net', '', '* Pictures of classes, subclasses, species, spells and creatures are icons from [game-icons.net](https://game-icons.net),',
          '  licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), recoloured for this app (`public/content-icons/`).',
          '* Authors: ' + ', '.join(sorted({ICON_AUTHORS.get(n.split('/')[0], n.split('/')[0]) for n in ICON_USED})) + '.', '']
lines += ['## Original content of this app', '', '* The trinket table and all user-interface text were written for this app and are released with the code under the MIT licence.', '']
(seed / 'SOURCES.md').write_text('\n'.join(lines) + '\n')
ogl = next(l for l in load('licenses') if l['key'] == 'ogl-10a')['desc'].strip()
ogl = re.sub(r'\s*15\.?\s*COPYRIGHT NOTICE.*$', '', ogl, flags=re.S | re.I)
sec15 = ['15. COPYRIGHT NOTICE', '', 'Open Game License v 1.0a Copyright 2000, Wizards of the Coast, LLC.', '',
         'System Reference Document 5.1 Copyright 2016, Wizards of the Coast, Inc.; Authors Mike Mearls, Jeremy Crawford, Chris Perkins, Rodney Thompson, Peter Lee, James Wyatt, Robert J. Schwalb, Bruce R. Cordell, Chris Sims, and Steve Townshend, based on original material by E. Gary Gygax and Dave Arneson.', '']
for dk in sorted(out):
    if dk in NOTICE15: sec15 += [NOTICE15[dk], '']
sec15 += ['D&D 2024 Game World (this app) Copyright 2026, Mislos.', '',
          'END OF LICENSE', '',
          'Designation of Open Game Content: all game content in seed/packs/*.json that comes from the OGL documents listed above.',
          'Product Identity: none of the listed publishers\' Product Identity is used; names and logos of this app are not Open Game Content.']
(ROOT / 'LICENSE-OGL.txt').write_text('OPEN GAME LICENSE Version 1.0a\n\n' + ogl + '\n\n' + '\n'.join(sec15) + '\n')
for dk, path, cnt in summary: print(f"{path:34} {sum(cnt.values()):5}  " + ', '.join(f"{k} {v}" for k, v in sorted(cnt.items())))
