// ════════════════════════════════════════════════════════════════
// DM TABLE ON THE SERVER
//  • the active encounter and the encounter library are stored in the database (not in the browser)
//  • enemy images are uploaded to the database
//  • creatures from the editor bring their image automatically (DM table, Bestiary, player card)
// ════════════════════════════════════════════════════════════════
(function(){
  const CAMP = () => (window.SERVER && window.SERVER.campaignId) || null;
  const img = name => (window.CONTENT_IMG && window.CONTENT_IMG.creature && window.CONTENT_IMG.creature[name]) || null;

  // ── Creature images wherever the creature is shown ────────────
  const _add = encAddFromForm;
  encAddFromForm = function(){
    const before = new Set(encLoad().enemies.map(x => x.id));
    _add();
    let changed = false;
    encLoad().enemies.forEach(x => { if(!before.has(x.id) && !x.img && x.beast && img(x.beast)){ x.img = img(x.beast); changed = true; } });
    if(changed){ encSave(); renderEncounterDMFull(); encBroadcast(); }
  };
  const _card = beastCard;
  beastCard = function(b){
    const html = _card(b); const u = img(b[0]); if(!u) return html;
    return html.replace(/^(\s*<div[^>]*>)/, `$1<img src="${u}" alt="" style="float:right;width:72px;height:72px;object-fit:cover;border-radius:6px;margin:0 0 4px 8px;border:1px solid var(--borderl);">`);
  };

  // ── Saving to the server ──────────────────────────────────────
  const DMSTORE = { presetsCache: [], saveTimer: null, ready: false };
  window.DMSTORE = DMSTORE;
  function putActive(){
    clearTimeout(DMSTORE.saveTimer);
    DMSTORE.saveTimer = setTimeout(async () => {
      try { await API.put(`/api/campaigns/${CAMP()}/encounters/active`, { data: _enc }); }
      catch(e){ showToast('⚠ Could not save the encounter to the server: ' + e.message); }
    }, 800);
  }
  async function syncPresets(list){
    const old = DMSTORE.presetsCache; DMSTORE.presetsCache = list;
    const keep = new Set(list.filter(p => p.id).map(p => p.id));
    try {
      for(const p of old) if(p.id && !keep.has(p.id)) await API.del(`/api/campaigns/${CAMP()}/encounters/${p.id}`);
      for(const p of list){
        const data = { enemies: p.enemies || [] };
        if(p.id) await API.put(`/api/campaigns/${CAMP()}/encounters/${p.id}`, { name: p.name, data });
        else { const r = await API.post(`/api/campaigns/${CAMP()}/encounters`, { name: p.name, data, isPreset: true }); p.id = r.id; }
      }
    } catch(e){ showToast('⚠ Could not save the encounter library: ' + e.message); }
  }

  DMSTORE.init = async function(cid){
    const list = await API.get(`/api/campaigns/${cid}/encounters`);
    const active = list.find(e => !e.isPreset && e.name === '__active__');
    DMSTORE.presetsCache = list.filter(e => e.isPreset).map(e => ({ id: e.id, name: e.name, enemies: (e.data && e.data.enemies) || [] }));
    // one-time migration from the browser (older version of the DM table)
    let local = null, localPresets = [];
    try { local = JSON.parse(localStorage.getItem('dnd_dm_encounter') || 'null'); localPresets = JSON.parse(localStorage.getItem('dnd_dm_presets') || '[]'); } catch(e){}
    // fill in missing parts (older or incomplete data shape)
    const norm = d => { const e = Object.assign(encDefault(), d && typeof d === 'object' ? d : {});
      if(!Array.isArray(e.enemies)) e.enemies = []; if(!e.players || typeof e.players !== 'object') e.players = {};
      e.enemies = e.enemies.filter(x => x && typeof x === 'object').map(x => Object.assign({ id: 'e' + (_encSeq++), name: 'Enemy', baseName: x.name || 'Enemy', ac: 10, hp: 1, maxHp: 1, tempHp: 0, init: 0, initMod: 0, conditions: [], hidden: false, notes: '' }, x, { conditions: Array.isArray(x.conditions) ? x.conditions : [] }));
      return e; };
    _enc = norm(active ? active.data : local);
    (_enc.enemies || []).forEach(e => { const n = parseInt(String(e.id).slice(1)); if(n >= _encSeq) _encSeq = n + 1; });

    // saving and the library now go through the server
    encLoad = () => _enc || (_enc = encDefault());
    encSave = () => { putActive(); };
    presets = () => DMSTORE.presetsCache.map(p => ({ id: p.id, name: p.name, enemies: p.enemies }));
    presetsStore = list => { syncPresets(list); };
    storageInfo = () => { const enc = Math.round(JSON.stringify(_enc).length / 1024), pre = Math.round(JSON.stringify(DMSTORE.presetsCache).length / 1024); return { enc, pre, total: enc + pre }; };
    // enemy image → database (only a link stays in the encounter)
    encSetImage = function(id){
      const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/jpeg,image/png,image/webp';
      f.onchange = () => { const file = f.files[0]; if(!file) return; const r = new FileReader();
        r.onload = () => { const im = new Image(); im.onload = async () => {
          const S = 384; const k = Math.min(1, S / Math.max(im.width, im.height)); const c = document.createElement('canvas');
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          try { const up = await API.post('/api/images', { campaignId: CAMP(), data: c.toDataURL('image/jpeg', 0.8) }); const x = encFindEnemy(id); if(x){ x.img = up.url; encSave(); renderEncounterDMFull(); encBroadcast(); } }
          catch(e){ showToast('Image upload failed: ' + e.message); } }; im.src = r.result; };
        r.readAsDataURL(file); };
      f.click();
    };

    if(!active && local && (local.enemies || []).length) putActive();
    if(!DMSTORE.presetsCache.length && localPresets.length){ syncPresets(localPresets.map(p => ({ name: p.name, enemies: p.enemies || [] }))); showToast(`📚 Encounter library moved from the browser to the server (${localPresets.length}).`); }
    DMSTORE.ready = true;
  };
})();
