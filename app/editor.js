// short label of the source book shown on base entries (full name in the tooltip)
const SRC_SHORT = { 'System Reference Document 5.2': 'SRD', '5e Core Concepts': 'SRD', 'Black Flag SRD': 'Black Flag', 'Tome of Beasts 1 (2023 Edition)': 'ToB 1', 'Tome of Beasts 2': 'ToB 2', 'Tome of Beasts 3': 'ToB 3', 'Creature Codex': 'C. Codex', 'Deep Magic for 5th Edition': 'Deep Magic', 'Deep Magic Extended': 'Deep Magic X', 'Tome of Heroes': 'ToH', 'Vault of Magic': 'VoM', "Spells That Don't Suck": 'STDS', 'Kobold Press Compilation': 'Kobold', 'Warlock Zine': 'Warlock', "Tal'dorei Campaign Setting": "Tal'Dorei", 'Open5e Originals': 'Open5e', 'D&D 2024 app (original content)': 'app' };
function srcLabel(i){ const s = i.data && i.data.src; return s ? (SRC_SHORT[s] || (s.length > 14 ? s.slice(0, 13) + '…' : s)) : 'base'; }
// ════════════════════════════════════════════════════════════════
// CONTENT EDITOR – forms for each type, JSON for advanced edits, images
// ════════════════════════════════════════════════════════════════
const $ = id => document.getElementById(id);
const CID = new URLSearchParams(location.search).get('campaign');
let ME, TYPES = [], ITEMS = [], CUR = null, DATA = {}, canBase = false, canCamp = false, TAB = 'form';
let ACT = null, LIN = null, FEAT = null;          // state of the row editors

// ── Value lists ────────────────────────────────────────────────
const L = {
  abil: ['str','dex','con','int','wis','cha'], abilAny: ['str','dex','con','int','wis','cha','any'],
  school: ['Abjuration','Conjuration','Divination','Enchantment','Evocation','Illusion','Necromancy','Transmutation'],
  casters: ['Bard','Cleric','Druid','Paladin','Ranger','Sorcerer','Warlock','Wizard'],
  classes: ['Barbarian','Bard','Cleric','Druid','Fighter','Monk','Paladin','Ranger','Rogue','Sorcerer','Warlock','Wizard'],
  dmg: ['Acid','Bludgeoning','Cold','Fire','Force','Lightning','Necrotic','Piercing','Poison','Psychic','Radiant','Slashing','Thunder'],
  wtype: ['Simple Melee','Simple Ranged','Martial Melee','Martial Ranged'],
  mastery: ['Cleave','Graze','Nick','Push','Sap','Slow','Topple','Vex'],
  size: ['Tiny','Small','Medium','Large','Huge','Gargantuan','Medium/Small'],
  skills: ['Acrobatics','Animal Handling','Arcana','Athletics','Deception','History','Insight','Intimidation','Investigation','Medicine','Nature','Perception','Performance','Persuasion','Religion','Sleight of Hand','Stealth','Survival'],
  rarity: ['Common','Uncommon','Rare','Very Rare','Legendary','Artifact'],
  mitype: ['Weapon','Armor','Shield','Ring','Wondrous','Potion','Scroll','Wand','Rod','Staff'],
  base: ['','weapon','armor','shield'], featcat: ['origin','general','fighting','epic'], gearcat: ['Gear','Pack','Tool','Ammunition','Focus'],
  amode: ['light','medium','heavy','shield'], optgroup: ['invocations','metamagic','maneuvers'], rarityLang: ['standard','rare'], level: [0,1,2,3,4,5,6,7,8,9]
};
const LBL = { str:'STR', dex:'DEX', con:'CON', int:'INT', wis:'WIS', cha:'CHA', any:'any', origin:'Origin', general:'General', fighting:'Fighting Style', epic:'Epic Boon',
  light:'Light', medium:'Medium', heavy:'Heavy', shield:'Shield', weapon:'weapon (chosen when added)', armor:'armor (chosen when added)', '':'—', standard:'Standard', rare:'Rare',
  invocations:'Eldritch Invocations', metamagic:'Metamagic', maneuvers:'Maneuvers', 0:'Cantrip', none:'no spellcasting', full:'full (like Wizard)', half:'half (like Paladin)', pact:'pact (like Warlock)',
  simple:'Simple', martial:'Martial', martialLight:'Martial (Light)', martialFinesseLight:'Martial (Finesse/Light)', fixed:'fixed number', level:'× class level', halfLevel:'half level', pb:'Proficiency Bonus', mod:'ability modifier', short:'Short Rest', long:'Long Rest' };

// ── Forms: [key, label, type, options/hint] ────────────────────
const FORMS = {
  creature: [['img','Image','image'],['type','Type (size and kind)','text','e.g. Medium Humanoid'],['cr','CR','text','e.g. 1/2'],['ac','AC','number'],['hp','HP','text','e.g. 21 (6d6)'],
    ['speed','Speed','text','e.g. 30 ft, Fly 60 ft'],['stats','Ability scores','stats'],['senses','Senses, resistances, immunities','text','Darkvision 60 ft · Resist Fire · Immune Poison · Vuln. Bludgeoning'],['actions','Attacks and traits','actions']],
  spell: [['level','Level','select',L.level],['school','School','select',L.school],['time','Casting time','text'],['range','Range','text'],['components','Components','text'],['duration','Duration','text'],
    ['concentration','Concentration','checkbox'],['ritual','Ritual','checkbox'],['classes','Classes','multi',L.casters],['desc','Description (the first dice, e.g. 4d6, are used for rolls)','textarea'],['upcast','Higher slot (e.g. +1d6 Fire for each spell slot level above 2.)','textarea']],
  species: [['size','Size','select',L.size],['speed','Speed (ft)','number'],['darkvision','Darkvision (ft, 0 = none)','number'],['desc','Description','textarea'],['traits','Traits (one per line)','list'],['options','Lineages / variants','lineages'],['fx','Effects on the sheet','traitfx']],
  weapon: [['type','Kind','select',L.wtype],['dmg','Damage','text','e.g. 1d8'],['dmgType','Damage type','select',L.dmg],['mastery','Mastery','select',L.mastery],['weight','Weight (lb)','number'],['cost','Cost','text'],['props','Properties (one per line, e.g. Finesse, Versatile (1d10))','list']],
  armor: [['mode','Type','select',L.amode],['base','Base AC','number'],['dexCap','Max DEX (empty = no limit)','number'],['str','Required STR','number'],['stealthDis','Disadvantage on Stealth','checkbox'],['weight','Weight (lb)','number'],['cost','Cost','text']],
  gear: [['category','Category','select',L.gearcat],['weight','Weight (lb)','number'],['cost','Cost','text']],
  feat: [['category','Category','select',L.featcat],['pre','Prerequisite','text'],['asi','Increases ability (+1)','multi',L.abilAny],['desc','Description','textarea'],['fx','Effects on the sheet','traitfx']],
  class: [['hd','Hit Die','select',['d6','d8','d10','d12']],['sp','Primary ability','text','e.g. INT or STR and CHA'],['saves','Saving throws','multi',L.abil],
    ['casting','Spellcasting','select',['none','full','half','pact']],['spellAbility','Spellcasting ability','select',['','int','wis','cha']],
    ['prepared','Prepared spells at levels 1–20 (comma-separated numbers)','numlist'],['cantrips','Cantrips (level:count, e.g. 1:2, 4:3, 10:4)','pairs'],
    ['features','Features by level','features'],['start','Class start','classstart'],['resources','Class resources (e.g. Rage, Ki)','resources'],['mcProfs','Multiclass – what it grants (text)','text']],
  background: [['abilities','Ability scores (choose 3)','multi',L.abil],['feat','Feat','text'],['skills','Skills (choose 2)','multi',L.skills],['tool','Tool','text'],['equip','Equipment A','textarea'],['desc','Description','textarea']],
  magic_item: [['img','Image','image'],['t','Type','select',L.mitype],['r','Rarity','select',L.rarity],['a','Attunement','attune'],['w','Weight (lb)','number'],['base','Base (for +X items)','select',L.base],
    ['ch','Charges (0 = none)','number'],['cons','Consumable (potion, scroll)','checkbox'],['d','Description','textarea'],['fx','Effects on the sheet','fx']],
  subclass: [['class','Class','select',L.classes],['desc','Description','textarea'],['features','Features by level','features']],
  class_option: [['group','Group','select',L.optgroup],['pre','Prerequisite','text'],['cost','Cost (Sorcery Points)','number'],['desc','Description','textarea']],
  language: [['rarity','Kind','select',L.rarityLang]],
  condition: [['desc','Description','textarea']],
  bastion_facility: [['level','From level','number'],['order','Order','text'],['prereq','Prerequisite','text'],['desc','Description','textarea']],
  trinket: [['roll','Number (d100)','number'],['text','Text','textarea']]
};
const NEW = {
  spell: { level: 1, school: 'Evocation', time: 'Action', range: '60 ft', components: 'V, S', duration: 'Instantaneous', concentration: false, ritual: false, classes: ['Wizard'], desc: '', upcast: '' },
  creature: { type: 'Medium Humanoid', cr: '1', ac: 12, hp: '11 (2d8+2)', speed: '30 ft', stats: [10,10,10,10,10,10], senses: 'PP 10', actions: '' },
  weapon: { type: 'Martial Melee', dmg: '1d8', dmgType: 'Slashing', props: [], mastery: 'Sap', weight: 3, cost: '15 GP' },
  armor: { mode: 'medium', base: 14, dexCap: 2, str: 0, stealthDis: false, weight: 20, cost: '50 GP' },
  species: { size: 'Medium', speed: 30, darkvision: 0, traits: [], desc: '' }, feat: { category: 'general', desc: '' },
  magic_item: { t: 'Wondrous', r: 'Uncommon', a: false, w: 1, fx: {}, d: '' }, gear: { category: 'Gear', weight: 1, cost: '1 GP' },
  background: { abilities: [], feat: '', skills: [], tool: '', equip: '', desc: '' }, subclass: { class: 'Fighter', desc: '', features: [] },
  class_option: { group: 'invocations', desc: '' },
  class: { hd: 'd8', sp: 'INT', saves: ['int','wis'], casting: 'none', spellAbility: '', features: [[1, 'First feature']], start: { skills: 2, list: [], weapons: ['simple'], armor: [], tools: '', equip: ['', '50 GP'] }, resources: [] }, language: { rarity: 'standard' }, condition: { desc: '' }, bastion_facility: { level: 5, order: 'Craft', desc: '', prereq: '' }, trinket: { roll: 1, text: '' }
};

// ── Creature attacks: text ↔ rows (the format the DM table can roll) ──
const ATK_RE = /^(?:Multiattack:\s*(\d+)×\s*)?([A-Za-z\u00C1-\u017D][^+,·:]*?)\s*\+(\d+),\s*(?:([^,]*ft),\s*)?(\d+d\d+(?:[+−-]\d+)?|\d+)\s*([BPS])?(?:\s*\+\s*(\d+d\d+\s*[A-Za-z]+))?(.*)$/;
function parseActions(s){
  let multi = 1;
  const rows = String(s || '').split(/\s*·\s*/).filter(Boolean).map(seg => {
    const m = seg.match(ATK_RE);
    if(m && !/save|DC/i.test(m[2])){ if(m[1]) multi = +m[1]; return { k: 'atk', name: m[2].trim(), bonus: m[3], reach: m[4] || '', dice: m[5].replace('−', '-'), type: m[6] || '', extra: m[7] || '', rest: (m[8] || '').trim() }; }
    const mm = seg.match(/^Multiattack:\s*(\d+)×\s*(.*)$/); if(mm){ multi = +mm[1]; seg = mm[2]; }
    return { k: 'txt', text: seg };
  });
  return { multi, rows };
}
function compileActions(multi, rows){
  let first = true;
  return rows.map(r => {
    let s;
    if(r.k === 'atk'){
      if(!r.name || !r.dice) return null;
      s = `${r.name.trim()} +${parseInt(r.bonus) || 0}, ${r.reach ? r.reach.trim() + ', ' : ''}${r.dice.trim()}${r.type ? ' ' + r.type : ''}${r.extra ? ' + ' + r.extra.trim() : ''}${r.rest ? ' ' + r.rest.trim() : ''}`;
      if(first && multi > 1) s = `Multiattack: ${multi}× ` + s;
      first = false;
    } else s = (r.text || '').trim();
    return s || null;
  }).filter(Boolean).join(' · ');
}

// ── Form fields ────────────────────────────────────────────────
const opt = (v, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(LBL[v] !== undefined ? LBL[v] : v)}</option>`;
function fieldHtml([k, label, t, o], d, ro){
  const dis = ro ? 'disabled' : ''; const v = d[k];
  const wrap = (inner, wide) => `<div class="${wide ? 'wide' : ''}"><label>${esc(label)}</label>${inner}</div>`;
  switch(t){
    case 'text': return wrap(`<input data-k="${k}" data-t="text" value="${esc(v ?? '')}" placeholder="${esc(o || '')}" ${dis}>`, String(o || '').length > 30);
    case 'number': return wrap(`<input data-k="${k}" data-t="number" type="number" step="any" value="${esc(v ?? '')}" ${dis}>`);
    case 'textarea': return wrap(richBox(`data-k="${k}" data-t="rich"`, v ?? '', ro, { ph: o || '' }), true);
    case 'checkbox': return wrap(`<div class="checks"><label><input type="checkbox" data-k="${k}" data-t="bool" ${v ? 'checked' : ''} ${dis}> yes</label></div>`);
    case 'select': return wrap(`<select data-k="${k}" data-t="${typeof o[0] === 'number' ? 'number' : 'text'}" ${dis}>${o.map(x => opt(x, v)).join('')}</select>`);
    case 'multi': { const arr = Array.isArray(v) ? v : []; return wrap(`<div class="checks" data-multi="${k}">${o.map(x => `<label><input type="checkbox" value="${esc(x)}" ${arr.includes(x) ? 'checked' : ''} ${dis}> ${esc(LBL[x] || x)}</label>`).join('')}</div>`, true); }
    case 'list': return wrap(richBox(`data-list="${k}"`, (Array.isArray(v) ? v : []).join('\n'), ro, { ph: o || '' }), true);
    case 'stats': { const a = Array.isArray(v) ? v : [10,10,10,10,10,10];
      return wrap(`<div class="stats">${['STR','DEX','CON','INT','WIS','CHA'].map((n, i) => `<div>${n}<input data-stat="${i}" type="number" min="1" max="30" value="${esc(a[i] ?? 10)}" ${dis}></div>`).join('')}</div>`, true); }
    case 'image': return wrap(`<div class="imgbox">${v ? `<img src="${esc(v)}" alt="">` : '<div class="ph">🖼</div>'}<div>${ro ? '' : `<button class="btn small" type="button" onclick="pickImage('${k}')">${v ? 'Change image' : 'Upload image'}</button> ${v ? `<button class="btn small danger" type="button" onclick="setField('${k}', null)">Remove</button>` : ''}`}
      <div class="muted" style="margin-top:.3rem;">JPG, PNG or WEBP – resized automatically. For creatures, the image is added to the enemy on the DM table automatically.</div></div></div>`, true);
    case 'attune': return wrap(`<div class="checks"><label><input type="checkbox" id="attOn" ${v ? 'checked' : ''} ${dis}> required</label></div><input id="attReq" value="${esc(typeof v === 'string' ? v : '')}" placeholder="requirement, e.g. Wizard (optional)" ${dis} style="margin-top:.3rem;">`);
    case 'fx': { const f = d.fx || {}; const n = (key, lab, txt) => `<div><label>${lab}</label><input data-fx="${key}" ${txt ? '' : 'type="number"'} value="${esc(f[key] ?? '')}" ${dis}></div>`;
      return wrap(`<div class="fgrid">${n('ac','AC +')}${n('save','Saves +')}${n('atk','Attack and damage +')}${n('spellAtk','Spell attack +')}${n('spellDc','Spell DC +')}${n('speedMin','Speed at least')}${n('heal','Healing (2d4+2)',1)}${n('dmgX','Extra damage (+1d6 Fire)',1)}</div>`, true); }
    case 'actions': return wrap(`<div class="row" style="margin-bottom:.3rem;"><span class="muted">Multiattack – attacks per action:</span><input id="actMulti" type="number" min="1" max="8" value="${ACT.multi}" style="width:70px;" ${dis}></div>
        <div class="rows" id="actRows"></div>${ro ? '' : `<div class="row"><button class="btn small" type="button" onclick="addAct('atk')">+ Attack</button><button class="btn small" type="button" onclick="addAct('txt')">+ Trait / other action</button></div>`}
        <div class="preview" id="actPrev"></div>`, true);
    case 'traitfx': { const f = d.fx || {}; const n = (key, lab) => `<div><label>${lab}</label><input data-tfx="${key}" type="number" value="${esc(f[key] ?? '')}" ${dis}></div>`;
      return wrap(`<div class="fgrid">${n('hpPerLevel','+HP per level')}${n('ac','AC +')}${n('speed','Speed + (ft)')}${n('init','Initiative +')}${n('save','All saves +')}</div>
        <label>Resistances</label><div class="checks" data-tfxres="1">${L.dmg.map(t => `<label><input type="checkbox" value="${t}" ${(f.res || []).includes(t) ? 'checked' : ''} ${dis}> ${t}</label>`).join('')}</div>`, true); }
    case 'numlist': return wrap(`<input data-numlist="${k}" value="${esc(Array.isArray(v) ? v.join(', ') : '')}" placeholder="e.g. 2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15" ${dis}>`, true);
    case 'pairs': return wrap(`<input data-pairs="${k}" value="${esc(Array.isArray(v) ? v.map(p => p.join(':')).join(', ') : '')}" placeholder="1:2, 4:3, 10:4" ${dis}>`, true);
    case 'classstart': { const st = d.start || {}; const eq = Array.isArray(st.equip) ? st.equip : ['', ''];
      const ms = (key, opts, cur) => `<div class="checks" data-cs="${key}">${opts.map(x => `<label><input type="checkbox" value="${x}" ${(cur || []).includes(x) ? 'checked' : ''} ${dis}> ${esc(LBL[x] || x)}</label>`).join('')}</div>`;
      return wrap(`<div class="fgrid"><div><label>Number of skills</label><input data-csn="skills" type="number" min="0" max="8" value="${esc(st.skills ?? 2)}" ${dis}></div>
        <div><label>Tools</label><input data-cst="tools" value="${esc(st.tools || '')}" ${dis}></div>
        <div><label>Weapon Mastery (level:count)</label><input data-csp="mastery" value="${esc(Array.isArray(st.mastery) ? st.mastery.map(p => p.join(':')).join(', ') : '')}" placeholder="1:2, 4:3" ${dis}></div>
        <div class="wide"><label>Skill choices</label>${ms('list', L.skills, st.list)}</div>
        <div class="wide"><label>Weapons</label>${ms('weapons', ['simple','martial','martialLight','martialFinesseLight'], st.weapons)}</div>
        <div class="wide"><label>Armor</label>${ms('armor', ['light','medium','heavy','shield'], st.armor)}</div>
        <div class="wide"><label>Equipment A (comma-separated)</label><input data-cse="0" value="${esc(eq[0] || '')}" ${dis}></div>
        <div class="wide"><label>Equipment B</label><input data-cse="1" value="${esc(eq[1] || '')}" placeholder="e.g. 50 GP" ${dis}></div></div>`, true); }
    case 'resources': return wrap(`<div class="rows" id="resRows"></div>${ro ? '' : `<button class="btn small" type="button" onclick="addRes()">+ Resource</button>`}
      <div class="muted">Maximum: fixed number, × class level, half level, Proficiency Bonus or ability modifier. Players see it in the resources panel and it recovers on a rest.</div>`, true);
    case 'lineages': return wrap(`<input id="linLabel" value="${esc(LIN.label || '')}" placeholder="Choice name, e.g. Elven Lineage (empty = no lineages)" ${dis}><div class="rows" id="linRows" style="margin-top:.3rem;"></div>${ro ? '' : `<button class="btn small" type="button" onclick="addLin()">+ Lineage</button>`}`, true);
    case 'features': return wrap(`<div class="rows" id="featRows"></div>${ro ? '' : `<button class="btn small" type="button" onclick="addFeat()">+ Feature</button>`}`, true);
  }
  return '';
}
// ── Row editors ────────────────────────────────────────────────
function renderActRows(ro){
  const box = $('actRows'); if(!box) return; const dis = ro ? 'disabled' : '';
  const del = i => ro ? '' : `<button class="btn small danger" type="button" onclick="ACT.rows.splice(${i},1);renderActRows()">✕</button>`;
  box.innerHTML = ACT.rows.map((r, i) => r.k === 'atk'
    ? `<div class="r" style="grid-template-columns:2fr 70px 1.2fr 1fr 80px 1.3fr 1.5fr auto;">
        <input placeholder="Name (Scimitar)" value="${esc(r.name)}" oninput="actSet(${i},'name',this.value)" ${dis}>
        <input placeholder="+attack" type="number" value="${esc(r.bonus)}" oninput="actSet(${i},'bonus',this.value)" ${dis} title="Attack bonus">
        <input placeholder="range (80/320 ft)" value="${esc(r.reach)}" oninput="actSet(${i},'reach',this.value)" ${dis}>
        <input placeholder="1d6+2" value="${esc(r.dice)}" oninput="actSet(${i},'dice',this.value)" ${dis} title="Damage dice">
        <select onchange="actSet(${i},'type',this.value)" ${dis}>${['','B','P','S'].map(x => `<option ${x === r.type ? 'selected' : ''} value="${x}">${{ '':'type…', B:'Bludg.', P:'Pierc.', S:'Slash.' }[x]}</option>`).join('')}</select>
        <input placeholder="extra: 2d6 Poison" value="${esc(r.extra)}" oninput="actSet(${i},'extra',this.value)" ${dis}>
        <input placeholder="note: and Prone" value="${esc(r.rest)}" oninput="actSet(${i},'rest',this.value)" ${dis}>${del(i)}</div>`
    : `<div class="r" style="grid-template-columns:1fr auto;align-items:start;">${richBox(`oninput="actSet(${i},'text',fromRich(this))"`, r.text || '', ro, { compact: true, ph: 'Trait or other action, e.g. Pack Tactics or Roar: WIS DC 11, Frightened' })}${del(i)}</div>`).join('')
    || '<p class="muted">No attacks yet.</p>';
  actPreview();
}
function actSet(i, k, v){ ACT.rows[i][k] = v; actPreview(); }
function addAct(k){ ACT.rows.push(k === 'atk' ? { k, name: '', bonus: 4, reach: '', dice: '1d6+2', type: 'S', extra: '', rest: '' } : { k, text: '' }); renderActRows(); }
function actPreview(){ const p = $('actPrev'); if(p) p.innerHTML = 'In the stat block: ' + (fmtRich(compileActions(parseInt($('actMulti')?.value) || 1, ACT.rows)) || '—'); }
function renderLinRows(ro){
  const box = $('linRows'); if(!box) return; const dis = ro ? 'disabled' : '';
  box.innerHTML = LIN.list.map((l, i) => `<div class="r" style="grid-template-columns:1fr 2fr 90px 100px auto;align-items:start;">
    <input placeholder="Name" value="${esc(l.name || '')}" oninput="LIN.list[${i}].name=this.value" ${dis}>
    ${richBox(`oninput="LIN.list[${i}].desc=fromRich(this)"`, l.desc || '', ro, { compact: true, ph: 'Description' })}
    <input placeholder="Speed" type="number" value="${esc(l.speed ?? '')}" oninput="LIN.list[${i}].speed=this.value===''?undefined:+this.value" ${dis}>
    <input placeholder="Darkvision" type="number" value="${esc(l.darkvision ?? '')}" oninput="LIN.list[${i}].darkvision=this.value===''?undefined:+this.value" ${dis}>
    ${ro ? '' : `<button class="btn small danger" type="button" onclick="LIN.list.splice(${i},1);renderLinRows()">✕</button>`}</div>`).join('');
}
function addLin(){ LIN.list.push({ name: '', desc: '' }); renderLinRows(); }
function renderFeatRows(ro){
  const box = $('featRows'); if(!box) return; const dis = ro ? 'disabled' : '';
  box.innerHTML = FEAT.map((f, i) => `<div class="r" style="grid-template-columns:70px 1fr 2fr auto;align-items:start;">
    <input type="number" min="1" max="20" value="${esc(f[0])}" oninput="FEAT[${i}][0]=+this.value" ${dis} title="Level">
    <input placeholder="Name" value="${esc(f[1] || '')}" oninput="FEAT[${i}][1]=this.value" ${dis}>
    ${richBox(`oninput="FEAT[${i}][2]=fromRich(this)"`, f[2] || '', ro, { compact: true, ph: 'Description' })}
    ${ro ? '' : `<button class="btn small danger" type="button" onclick="FEAT.splice(${i},1);renderFeatRows()">✕</button>`}</div>`).join('');
}
function addFeat(){ FEAT.push([3, '', '']); renderFeatRows(); }
let RES = [];
function renderResRows(ro){
  const box = $('resRows'); if(!box) return; const dis = ro ? 'disabled' : '';
  box.innerHTML = RES.map((r, i) => `<div class="r" style="grid-template-columns:1.5fr 1.4fr 70px 80px 110px 70px auto;">
    <input placeholder="Name (Ki Points)" value="${esc(r.name || '')}" oninput="RES[${i}].name=this.value" ${dis}>
    <select onchange="RES[${i}].kind=this.value" ${dis}>${['fixed','level','halfLevel','pb','mod'].map(x => `<option value="${x}" ${r.kind === x ? 'selected' : ''}>${LBL[x]}</option>`).join('')}</select>
    <input type="number" step="any" placeholder="value" value="${esc(r.value ?? 1)}" oninput="RES[${i}].value=+this.value" ${dis} title="Number or multiple of level">
    <select onchange="RES[${i}].ability=this.value" ${dis} title="Ability for the modifier">${L.abil.map(x => `<option value="${x}" ${r.ability === x ? 'selected' : ''}>${LBL[x]}</option>`).join('')}</select>
    <select onchange="RES[${i}].reset=this.value" ${dis}>${['long','short'].map(x => `<option value="${x}" ${r.reset === x ? 'selected' : ''}>${LBL[x]}</option>`).join('')}</select>
    <input type="number" min="1" max="20" value="${esc(r.from ?? 1)}" oninput="RES[${i}].from=+this.value" ${dis} title="From level">
    ${ro ? '' : `<button class="btn small danger" type="button" onclick="RES.splice(${i},1);renderResRows()">✕</button>`}</div>`).join('');
}
function addRes(){ RES.push({ name: '', kind: 'fixed', value: 2, ability: 'cha', reset: 'long', from: 1 }); renderResRows(); }

// ── Form → data (unknown fields are preserved) ─────────────────
function curType(){ return CUR ? CUR.type : $('type').value; }
function collect(){
  if(TAB === 'json') return JSON.parse($('json').value);
  const d = JSON.parse(JSON.stringify(DATA));
  const box = $('formBox'); if(!box) return d;
  box.querySelectorAll('[data-k]').forEach(el => {
    const k = el.dataset.k, t = el.dataset.t;
    if(t === 'bool') d[k] = el.checked;
    else if(t === 'number') d[k] = el.value === '' ? (k === 'dexCap' ? null : 0) : Number(el.value);
    else if(t === 'rich') d[k] = fromRich(el);
    else d[k] = el.value;
  });
  box.querySelectorAll('[data-multi]').forEach(el => { d[el.dataset.multi] = [...el.querySelectorAll('input:checked')].map(c => c.value); });
  box.querySelectorAll('[data-list]').forEach(el => {
    const raw = fromRich(el).replace(/^\s*\n+|\n+\s*$/g, '');
    if(!raw.trim()){ d[el.dataset.list] = []; return; }
    const lines = raw.split('\n').map(s => s.trim());
    d[el.dataset.list] = el.dataset.list === 'traits' ? lines : lines.filter(Boolean);
  });
  if(box.querySelector('[data-stat]')) d.stats = [...box.querySelectorAll('[data-stat]')].map(i => Math.max(1, Math.min(30, parseInt(i.value) || 10)));
  if($('actRows')) d.actions = compileActions(parseInt($('actMulti').value) || 1, ACT.rows);
  if($('linRows')){ const lab = $('linLabel').value.trim(); const list = LIN.list.filter(l => l.name); if(lab && list.length) d.options = { label: lab, list }; else delete d.options; }
  if($('featRows')) d.features = FEAT.filter(f => f[1]);
  if($('attOn')) d.a = $('attOn').checked ? ($('attReq').value.trim() || true) : false;
  if(box.querySelector('[data-fx]')){ const fx = Object.assign({}, d.fx || {}); box.querySelectorAll('[data-fx]').forEach(i => { const k = i.dataset.fx; if(i.value === '') delete fx[k]; else fx[k] = ['heal','dmgX'].includes(k) ? i.value : Number(i.value); }); d.fx = fx; }
  const pairs = str => String(str || '').split(/[,;]\s*/).map(x => x.split(':').map(n => parseInt(n))).filter(p => p.length === 2 && p.every(Number.isFinite));
  box.querySelectorAll('[data-numlist]').forEach(el => { const a = el.value.split(/[,;\s]+/).map(n => parseInt(n)).filter(Number.isFinite); if(a.length) d[el.dataset.numlist] = a; else delete d[el.dataset.numlist]; });
  box.querySelectorAll('[data-pairs]').forEach(el => { const a = pairs(el.value); if(a.length) d[el.dataset.pairs] = a; else delete d[el.dataset.pairs]; });
  if(box.querySelector('[data-tfx]')){ const fx = {}; box.querySelectorAll('[data-tfx]').forEach(i => { if(i.value !== '' && Number(i.value)) fx[i.dataset.tfx] = Number(i.value); });
    const res = [...box.querySelectorAll('[data-tfxres] input:checked')].map(c => c.value); if(res.length) fx.res = res; if(Object.keys(fx).length) d.fx = fx; else delete d.fx; }
  if(box.querySelector('[data-csn]')){ const st = Object.assign({}, d.start || {});
    st.skills = parseInt(box.querySelector('[data-csn]').value) || 0; st.tools = box.querySelector('[data-cst]').value;
    box.querySelectorAll('[data-cs]').forEach(el => { st[el.dataset.cs] = [...el.querySelectorAll('input:checked')].map(c => c.value); });
    const m = pairs(box.querySelector('[data-csp]').value); if(m.length) st.mastery = m; else delete st.mastery;
    st.equip = [...box.querySelectorAll('[data-cse]')].map(i => i.value.trim()).filter(Boolean); d.start = st; }
  if($('resRows')) d.resources = RES.filter(r => r.name && r.name.trim());
  if(curType() === 'class'){ d.slots = d.casting && d.casting !== 'none' ? true : null; }
  if(curType() === 'feat' && Array.isArray(d.asi) && !d.asi.length) delete d.asi;
  return d;
}
function loadEditors(){ RES = Array.isArray(DATA.resources) ? JSON.parse(JSON.stringify(DATA.resources)) : []; ACT = parseActions(DATA.actions); const o = DATA.options || {}; LIN = { label: o.label || '', list: Array.isArray(o.list) ? JSON.parse(JSON.stringify(o.list)) : [] }; FEAT = Array.isArray(DATA.features) ? DATA.features.map(f => [...f]) : []; }
function setField(k, v){ try { DATA = collect(); } catch(e){} DATA[k] = v; renderDetail(true); }

// ── Images: resize in the browser and upload to the database ──
function pickImage(k){
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/jpeg,image/png,image/webp';
  f.onchange = () => {
    const file = f.files[0]; if(!file) return; if(file.size > 20 * 1024 * 1024) return alert('The file is too large.');
    const r = new FileReader();
    r.onload = () => { const img = new Image();
      img.onload = async () => {
        const MAX = 512; const s = Math.min(1, MAX / Math.max(img.width, img.height)); const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        try { const up = await API.post('/api/images', { campaignId: CID ? Number(CID) : null, data: c.toDataURL('image/jpeg', 0.82) }); setField(k, up.url); }
        catch(x){ alert('Upload failed: ' + x.message); }
      };
      img.onerror = () => alert('The file cannot be opened as an image.'); img.src = r.result; };
    r.readAsDataURL(file);
  };
  f.click();
}

// ── List and detail ────────────────────────────────────────────
async function init(){
  ME = await API.me();
  TYPES = await API.get('/api/content/types');
  canBase = ME.user.role === 'admin';
  if(CID){ const c = await API.get(`/api/campaigns/${CID}`); canCamp = c.myRole === 'dm' || c.myRole === 'admin'; $('scopeName').textContent = '· campaign ' + c.name; }
  else { $('scopeName').textContent = '· base content (all campaigns)'; $('scope').value = 'base'; $('scope').disabled = true; }
  $('help').textContent = CID
    ? 'New entries and edits apply only to this campaign. To change a base entry, use “Edit in campaign” – this creates a copy that replaces it in the campaign.'
    : 'Base content applies to all campaigns. Only an admin can change it.';
  $('type').innerHTML = TYPES.map(t => `<option value="${t.type}">${esc(t.label)} (${t.baseCount})</option>`).join('');
  $('type').value = 'creature';
  $('newBtn').style.display = (CID ? canCamp : canBase) ? '' : 'none';
  ['type','scope'].forEach(id => $(id).addEventListener('change', () => { CUR = null; $('detail').innerHTML = '<p class="muted">Pick an entry from the list or create a new one.</p>'; load(); }));
  let t; $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
  $('newBtn').addEventListener('click', () => edit(null));
  load();
}
async function load(){
  const p = new URLSearchParams({ type: $('type').value, scope: $('scope').value }); if(CID) p.set('campaign', CID); if($('q').value) p.set('q', $('q').value);
  ITEMS = await API.get('/api/content?' + p);
  const over = new Set(ITEMS.filter(i => i.campaignId).map(i => i.key));
  const vis = ITEMS.filter(i => i.campaignId || !over.has(i.key));
  $('count').textContent = `${vis.length} entries`;
  $('list').innerHTML = vis.map(i => `<div class="item ${CUR && CUR.id === i.id ? 'sel' : ''}" onclick="edit(${i.id})">
    <span class="row" style="gap:.4rem;flex-wrap:nowrap;min-width:0;">${i.data.img ? `<img src="${esc(i.data.img)}" alt="">` : ''}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(i.name)}${i.hidden ? ' <span class="muted">(hidden)</span>' : ''}</span></span>
    <span class="src ${i.source}" title="${esc((i.data && i.data.src) || '')}">${i.source === 'base' ? esc(srcLabel(i)) : i.source === 'override' ? 'edited' : 'homebrew'}</span></div>`).join('') || '<p class="muted" style="padding:.6rem;">Nothing found.</p>';
}
function writable(){ const isBase = CUR && !CUR.campaignId; return CUR ? (isBase ? canBase && !CID : canCamp || canBase) : (CID ? canCamp : canBase); }
function edit(id){
  CUR = id ? ITEMS.find(i => i.id === id) : null;
  const type = curType();
  DATA = JSON.parse(JSON.stringify(CUR ? CUR.data : (NEW[type] || {})));
  TAB = FORMS[type] ? 'form' : 'json';
  renderDetail(); load();
}
function renderDetail(keepEditors){
  const type = curType(); const ro = !writable(); const isBase = CUR && !CUR.campaignId;
  if(!keepEditors) loadEditors();
  const nameNow = $('name') ? $('name').value : null;
  const nameVal = nameNow !== null && keepEditors ? nameNow : (CUR ? CUR.name : (DATA.name || DATA.n || ''));
  const typeLabel = (TYPES.find(t => t.type === type) || {}).label || type;
  $('detail').innerHTML = `
    <h2>${CUR ? esc(CUR.name) : 'New entry'} <span class="muted" style="font-size:.8rem;">${esc(typeLabel)}${CUR ? ' · ' + (CUR.source === 'base' ? esc((CUR.data && CUR.data.src) || 'base') : CUR.source === 'override' ? 'edited for campaign' : 'homebrew') : ''}</span></h2>
    ${ro && isBase && CID && canCamp ? '<p class="muted">This is a base entry. To change it for your campaign, click “Edit in campaign”.</p>' : ''}
    <label>Name</label><input id="name" value="${esc(nameVal)}" maxlength="120" ${ro ? 'disabled' : ''}>
    <div class="tabs">${FORMS[type] ? `<button class="btn small ${TAB === 'form' ? 'on' : ''}" type="button" onclick="switchTab('form')">Form</button>` : ''}<button class="btn small ${TAB === 'json' ? 'on' : ''}" type="button" onclick="switchTab('json')">JSON (advanced)</button></div>
    ${TAB === 'form' && FORMS[type] ? `<div class="fgrid" id="formBox">${FORMS[type].map(f => fieldHtml(f, DATA, ro)).join('')}</div>`
      : `<textarea id="json" spellcheck="false" ${ro ? 'readonly' : ''}>${esc(JSON.stringify(DATA, null, 2))}</textarea>`}
    <div class="error" id="err"></div>
    <div class="row">
      ${ro ? '' : '<button class="btn primary" type="button" onclick="save()">💾 Save</button>'}
      ${isBase && CID && canCamp ? '<button class="btn" type="button" onclick="override()">✎ Edit in campaign</button>' : ''}
      ${CUR && CUR.campaignId && !ro ? `<label style="margin:0;display:flex;align-items:center;gap:.3rem;text-transform:none;font-family:inherit;font-size:.95rem;letter-spacing:0;"><input type="checkbox" id="hidden" style="width:auto;" ${CUR.hidden ? 'checked' : ''}> hide in campaign</label>` : ''}
      ${CUR && !ro ? `<button class="btn danger" type="button" onclick="del()">${CUR.source === 'override' ? '↺ Revert to base' : '🗑 Delete'}</button>` : ''}
    </div>`;
  renderActRows(ro); renderLinRows(ro); renderFeatRows(ro); renderResRows(ro);
  if($('actMulti')) $('actMulti').addEventListener('input', actPreview);
}
function switchTab(t){
  try { DATA = collect(); } catch(e){ $('err').textContent = 'Invalid JSON: ' + e.message; return; }
  TAB = t; renderDetail();
}
async function save(){
  $('err').textContent = '';
  let data; try { data = collect(); } catch(e){ $('err').textContent = 'Invalid JSON: ' + e.message; return; }
  const name = $('name').value.trim(); if(!name){ $('err').textContent = 'Enter a name.'; return; }
  const type = curType();
  if(type === 'spell' && !data.id) data.id = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if(type === 'magic_item') data.n = name; else data.name = name;
  if(!data.img) delete data.img;
  try {
    if(CUR) CUR = await API.put(`/api/content/${CUR.id}`, { name, data, hidden: $('hidden') ? $('hidden').checked : false });
    else CUR = await API.post('/api/content', { type, name, key: type === 'spell' ? data.id : undefined, data, campaignId: CID ? Number(CID) : null });
    DATA = JSON.parse(JSON.stringify(CUR.data)); await load(); renderDetail();
    $('err').innerHTML = '<span class="ok">✓ Saved. Players will see it after reloading the sheet.</span>';
  } catch(x){ $('err').textContent = x.message; }
}
async function override(){ try { const r = await API.post(`/api/content/${CUR.id}/override`, { campaignId: Number(CID) }); await load(); edit(r.id); } catch(x){ $('err').textContent = x.message; } }
async function del(){
  if(!confirm(`Really ${CUR.source === 'override' ? 'revert to the original base version' : 'delete'} “${CUR.name}”?`)) return;
  try { await API.del(`/api/content/${CUR.id}`); CUR = null; $('detail').innerHTML = '<p class="muted">Done.</p>'; load(); } catch(x){ $('err').textContent = x.message; }
}
init().catch(e => alert(e.message));
