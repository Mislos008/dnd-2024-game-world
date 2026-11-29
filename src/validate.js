// ════════════════════════════════════════════════════════════════
// INPUT VALIDATION – nothing reaches the database unchecked
// ════════════════════════════════════════════════════════════════
class ValidationError extends Error { constructor(msg){ super(msg); this.status = 400; } }
const fail = m => { throw new ValidationError(m); };

function str(v, name, { min = 0, max = 200, pattern } = {}){
  if(typeof v !== 'string') fail(`${name}: expected text.`);
  const s = v.trim();
  if(s.length < min) fail(`${name}: at least ${min} characters.`);
  if(s.length > max) fail(`${name}: at most ${max} characters.`);
  if(pattern && !pattern.test(s)) fail(`${name}: invalid format.`);
  if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s)) fail(`${name}: contains disallowed characters.`);
  return s;
}
function int(v, name, { min = -1e9, max = 1e9 } = {}){
  const n = typeof v === 'string' ? Number(v) : v;
  if(!Number.isInteger(n) || n < min || n > max) fail(`${name}: whole number ${min}–${max}.`);
  return n;
}
function optInt(v, name, o){ return v === undefined || v === null || v === '' ? null : int(v, name, o); }
function obj(v, name, maxBytes){
  if(!v || typeof v !== 'object' || Array.isArray(v)) fail(`${name}: expected an object.`);
  const json = JSON.stringify(v);
  if(json.length > maxBytes) fail(`${name}: too large (${Math.round(json.length / 1024)} kB, max ${Math.round(maxBytes / 1024)} kB).`);
  return json;
}
const USERNAME = /^[a-zA-Z0-9._-]{3,32}$/;
const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
const DICE = /^\d{1,2}d\d{1,3}([+-]\d{1,3})?$|^\d{1,3}$/;
const slug = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'item';

// Game content types (database sections) + minimum data requirements
const CONTENT_TYPES = {
  spell:            { label: 'Spells',           check: d => { int(d.level, 'level', { min: 0, max: 9 }); str(d.school || '', 'school', { max: 40 }); if(d.classes && !Array.isArray(d.classes)) fail('classes: must be a list'); } },
  weapon:           { label: 'Weapons',          check: d => { if(!DICE.test(String(d.dmg || '').replace(/\s/g, ''))) fail('dmg: e.g. 1d8'); str(d.type || '', 'type', { max: 40 }); } },
  armor:            { label: 'Armor',            check: d => { int(d.base, 'base', { min: 0, max: 30 }); } },
  gear:             { label: 'Gear and tools',    check: () => {} },
  species:          { label: 'Species',          check: d => { if(d.speed !== undefined) int(d.speed, 'speed', { min: 0, max: 120 }); } },
  background:       { label: 'Backgrounds',      check: d => { if(d.abilities && !Array.isArray(d.abilities)) fail('abilities: must be a list'); } },
  feat:             { label: 'Feats',            check: d => { if(d.category && !['origin','general','fighting','epic'].includes(d.category)) fail('category: origin/general/fighting/epic'); } },
  class:            { label: 'Classes',          check: d => { if(d.hd && !/^d(6|8|10|12)$/.test(d.hd)) fail('hd: d6/d8/d10/d12'); } },
  subclass:         { label: 'Subclasses',       check: d => { str(d.class || '', 'class', { min: 1, max: 40 }); } },
  class_option:     { label: 'Class options',    check: () => {} },
  magic_item:       { label: 'Magic items',      check: () => {} },
  creature:         { label: 'Creatures', check: d => { if(d.ac !== undefined) int(Number(d.ac), 'ac', { min: 0, max: 40 }); } },
  language:         { label: 'Languages',        check: () => {} },
  condition:        { label: 'Conditions',       check: () => {} },
  bastion_facility: { label: 'Bastion facilities',check: () => {} },
  trinket:          { label: 'Trinkets',         check: () => {} }
};
function contentType(t){ if(!CONTENT_TYPES[t]) fail('Unknown content type.'); return t; }

module.exports = { ValidationError, fail, str, int, optInt, obj, USERNAME, KEY, slug, CONTENT_TYPES, contentType };
