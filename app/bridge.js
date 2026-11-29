// ════════════════════════════════════════════════════════════════
// BRIDGE SHEET ↔ SERVER
//  • loads the character from the database and saves it automatically (with conflict protection)
//  • replaces the sheet's built-in data (spells, weapons, species…) with content from the database
// ════════════════════════════════════════════════════════════════
(function(){
  const qs = new URLSearchParams(location.search);
  const CHAR = qs.get('char') ? Number(qs.get('char')) : null;
  const CAMP = qs.get('campaign') ? Number(qs.get('campaign')) : null;
  const DM_MODE = qs.get('dm') === '1';
  const S = { version: null, lastJson: null, saving: false, conflict: false, canWrite: false, campaignId: CAMP, timer: null, me: null };
  window.SERVER = S;

  // ── App top bar ───────────────────────────────────────────────
  function injectBar(){
    const bar = document.createElement('div');
    bar.id = 'serverBar'; bar.className = 'no-print';
    bar.style.cssText = 'position:sticky;top:0;z-index:920;background:#1a1208;color:#e0b84a;border-bottom:2px solid #b8862b;padding:6px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-family:Cinzel,serif;font-size:12px;';
    bar.innerHTML = `<a href="/app/" style="color:#e0b84a;text-decoration:none;font-weight:700;">← Game World</a>
      <span id="sbTitle" style="font-weight:700;color:#fff;"></span>
      <span id="sbStatus" style="margin-left:auto;color:#c9b48a;"></span>
      <button id="sbHistory" style="display:none;font-family:inherit;font-size:11px;background:transparent;color:#e0b84a;border:1px solid #6b4f1a;border-radius:4px;padding:3px 8px;cursor:pointer;">🕘 Versions</button>
      <span id="sbUser" style="color:#c9b48a;"></span>
      <span style="color:#e0b84a;font-size:10px;letter-spacing:.08em;opacity:.9;border-left:1px solid #4a3620;padding-left:8px;">Powered by <strong>Mislos</strong></span>`;
    document.body.insertBefore(bar, document.body.firstChild);
    document.getElementById('sbHistory').onclick = showVersions;
    // local slots are replaced by the server – hide them
    const slot = document.getElementById('saveSlot'); if(slot){ slot.style.display = 'none'; const info = document.getElementById('slotInfo'); if(info) info.style.display = 'none'; }
    // legacy buttons of the standalone sheet (browser save slots, old export/import) – the server saves automatically
    document.querySelectorAll('button[onclick="saveChar()"], button[onclick="loadChar()"], button[onclick="exportChar()"]').forEach(b => b.style.display = 'none');
    const oldImp = document.querySelector('input[onchange^="importChar"]'); const oldLbl = oldImp && oldImp.closest('label'); if(oldLbl) oldLbl.style.display = 'none';
    const slotLbl = slot && slot.previousElementSibling; if(slotLbl && /save slot/i.test(slotLbl.textContent)) slotLbl.style.display = 'none';
    if(DM_MODE){
      document.body.style.background = '#110c06';
      const sh = document.querySelector('.sheet'); if(sh) sh.style.display = 'none';
      const ov = document.getElementById('dm-party-overlay');
      if(ov){ ov.style.display = 'block'; ov.style.top = '36px'; }
    }
  }
  function status(txt, bad){ const el = document.getElementById('sbStatus'); if(el){ el.textContent = txt; el.style.color = bad ? '#ff8a80' : '#c9b48a'; } }

  // ── Database content → sheet data ─────────────────────────────
  function refill(arr, items){ arr.length = 0; items.forEach(x => arr.push(x)); }
  function applyBundle(T){
    const d = t => (T[t] || []).map(x => x.data);
    window.CONTENT_IMG = {};
    Object.keys(T).forEach(t => { window.CONTENT_IMG[t] = {}; T[t].forEach(x => { if(x.data && x.data.img) window.CONTENT_IMG[t][x.data.name || x.data.n || x.name] = x.data.img; }); });
    try {
      if(T.spell) refill(SPELLS_2024_DB, d('spell'));
      // damage dice for spells without a hand-tuned SPELL_DICE entry (from Open5e data: data.dice)
      if(T.spell && typeof SPELL_DICE === 'object') d('spell').forEach(sp => { if(sp.dice && sp.dice.d && sp.id && !SPELL_DICE[sp.id]) SPELL_DICE[sp.id] = { d: sp.dice.d, t: sp.dice.t || '', up: sp.dice.up }; });
      if(T.weapon) refill(WEAPONS_2024_DB, d('weapon'));
      if(T.armor) refill(ARMOR_2024_DB, d('armor').filter(a => a.mode !== 'shield'));
      if(T.gear) refill(GEAR_2024_DB, d('gear').map(g => [g.name, g.weight || 0, g.cost || '', g.category || 'Gear']));
      if(T.species) refill(SPECIES_2024, d('species'));
      if(T.background) refill(BACKGROUNDS_2024, d('background'));
      if(T.feat){ ['origin','general','fighting','epic'].forEach(c => refill(FEATS_2024[c], d('feat').filter(f => (f.category || 'general') === c))); }
      if(T.magic_item) refill(MAGIC_ITEMS, d('magic_item').map(m => Object.assign({ fx: {} }, m, { n: m.n || m.name })));
      if(T.creature) refill(BEASTS_2024, d('creature').map(b => [b.name, b.type || '', String(b.cr || '0'), Number(b.ac) || 10, String(b.hp || '1'), b.speed || '30 ft', Array.isArray(b.stats) ? b.stats : [10,10,10,10,10,10], b.senses || '', b.actions || '']));
      if(T.class_option){ Object.keys(CLASS_OPTIONS_2024).forEach(g => refill(CLASS_OPTIONS_2024[g].list, d('class_option').filter(o => o.group === g))); }
      if(T.subclass){
        const by = {}; d('subclass').forEach(s => { (by[s.class] = by[s.class] || []).push({ name: s.name, desc: s.desc || '' }); if(s.features) SUBCLASS_FEATURES_2024[s.name] = s.features; if(s.spells) SUBCLASS_SPELLS[s.name] = s.spells; });
        Object.keys(by).forEach(c => { if(!SUBCLASSES_2024[c]) SUBCLASSES_2024[c] = []; refill(SUBCLASSES_2024[c], by[c]); });
      }
      if(T.class){ window.CLASS_EXT = {}; d('class').forEach(c => { if(c.casting || c.resources || c.spellAbility) window.CLASS_EXT[c.name] = c; const ex = CLASSES.find(x => x.name === c.name); const base = { name: c.name, hd: c.hd || 'd8', sp: c.sp || '', saves: c.saves || [], slots: c.slots || (c.casting && c.casting !== 'none' ? true : null) };
        if(ex) Object.assign(ex, base); else CLASSES.push(base);
        if(c.features) CLASS_FEATURES_2024[c.name] = c.features; if(c.start) CLASS_START_2024[c.name] = c.start; if(c.prepared) PREPARED_2024[c.name] = c.prepared; if(c.cantrips) CANTRIPS_KNOWN[c.name] = c.cantrips; }); }
      if(T.language){ refill(LANGUAGES_2024.standard, d('language').filter(l => l.rarity !== 'rare').map(l => l.name)); refill(LANGUAGES_2024.rare, d('language').filter(l => l.rarity === 'rare').map(l => l.name)); }
      if(T.condition) d('condition').forEach(c => { RULES_CONDITIONS[c.name] = c.desc; });
      if(T.bastion_facility) refill(BASTION_SPECIAL, d('bastion_facility').map(f => [f.name, f.level || 5, f.order || '', f.desc || '', f.prereq || '']));
      if(T.trinket) refill(TRINKETS_SK, d('trinket').sort((a, b) => (a.roll || 0) - (b.roll || 0)).map(t => t.text));
      if(typeof loadHomebrewData === 'function') loadHomebrewData();   // custom creations from the DM workshop
      if(typeof applyClassExt === 'function') applyClassExt();          // custom classes: spellcasting, resources
    } catch(e){ console.error('[bridge] content', e); showToast('Part of the database content could not be loaded.'); }
  }

  // ── Saving the character ──────────────────────────────────────
  const snap = () => JSON.stringify(gatherState());
  async function save(force){
    if(!CHAR || !S.canWrite || S.saving || (S.conflict && !force)) return;
    let js; try { js = snap(); } catch(e){ return; }
    if(js === S.lastJson && !force) return;
    if(js.length > 1_800_000){ status('⚠ The character is too large (shrink the portrait/images).', true); return; }
    S.saving = true; status('☁ saving…');
    try {
      const name = (document.getElementById('charName')?.value || '').trim().slice(0, 60) || undefined;
      const r = await API.put(`/api/characters/${CHAR}`, { version: S.version, data: JSON.parse(js), name, force: !!force });
      S.version = r.version; S.lastJson = js; S.conflict = false;
      status(`☁ saved ${new Date(r.updatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`);
      if(name) document.getElementById('sbTitle').textContent = name;
    } catch(e){
      if(e.status === 409){ S.conflict = true; showConflict(); }
      else status('⚠ not saved: ' + e.message, true);
    } finally { S.saving = false; }
  }
  function scheduleSave(){ clearTimeout(S.timer); S.timer = setTimeout(() => save(false), 2000); }
  function showConflict(){
    status('⚠ version conflict', true);
    let box = document.getElementById('conflictBox');
    if(!box){ box = document.createElement('div'); box.id = 'conflictBox'; document.body.appendChild(box); }
    box.style.cssText = 'position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:990;background:#fff6e0;border:2px solid #8b1e1e;border-radius:8px;padding:12px 16px;max-width:92vw;box-shadow:0 10px 30px rgba(0,0,0,.4);font-family:Georgia,serif;';
    box.innerHTML = `<strong>Someone else saved this character in the meantime</strong> (another device or the DM).<br>What now?
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
        <button id="cfLoad" style="padding:6px 10px;cursor:pointer;">⬇ Load the server version</button>
        <button id="cfKeep" style="padding:6px 10px;cursor:pointer;">⬆ Overwrite with my version</button></div>`;
    document.getElementById('cfLoad').onclick = async () => { box.remove(); await loadCharacter(); };
    document.getElementById('cfKeep').onclick = async () => { box.remove(); S.conflict = false; await save(true); };
  }
  async function loadCharacter(){
    const ch = await API.get(`/api/characters/${CHAR}`);
    S.version = ch.version; S.canWrite = ch.canWrite; S.conflict = false; S.isOwner = !!ch.isOwner;
    if(S.campaignId !== ch.campaignId){ S.campaignId = ch.campaignId; }
    if(ch.data && Object.keys(ch.data).length) applyState(ch.data);
    else { const n = document.getElementById('charName'); if(n){ n.value = ch.name; } updateAll(); }
    S.lastJson = snap();
    document.getElementById('sbTitle').textContent = ch.name + (ch.isOwner ? '' : ` (${ch.ownerName || 'player'} – DM access)`);
    document.getElementById('sbHistory').style.display = '';
    status(ch.canWrite ? '☁ loaded from the server' : '👁 read-only');
    if(!ch.data || !Object.keys(ch.data).length) save(true);   // new character – first save
  }
  async function showVersions(){
    const v = await API.get(`/api/characters/${CHAR}/versions`);
    if(!v.length){ showToast('No older versions yet.'); return; }
    const list = v.slice(0, 15).map((x, i) => `${i + 1}) version ${x.version} – ${new Date(x.savedAt).toLocaleString('en-GB')}`).join('\n');
    const pick = prompt(`Restore an older version? Enter the line number:\n\n${list}`); const i = parseInt(pick) - 1;
    if(isNaN(i) || !v[i]) return;
    if(!confirm(`Restore version ${v[i].version}? The current state will be saved to the history.`)) return;
    await save(false); await API.post(`/api/characters/${CHAR}/restore`, { version: v[i].version }); await loadCharacter(); showToast('Version restored.');
  }

  // ── Start ─────────────────────────────────────────────────────
  async function start(){
    injectBar(); status('⏳ connecting…');
    S.me = await API.me();
    document.getElementById('sbUser').textContent = S.me.user.displayName;
    let campaignId = CAMP;
    if(CHAR){ const meta = await API.get(`/api/characters/${CHAR}`); campaignId = meta.campaignId; }
    const bundle = await API.get('/api/content/bundle' + (campaignId ? `?campaign=${campaignId}` : ''));
    applyBundle(bundle.types);
    if(CHAR){
      await loadCharacter();
      document.addEventListener('input', scheduleSave, true);
      document.addEventListener('change', scheduleSave, true);
      document.addEventListener('click', () => setTimeout(scheduleSave, 300), true);   // changes via buttons and dialogs
      setInterval(() => save(false), 20000);
      window.addEventListener('beforeunload', () => {
        if(!S.canWrite || S.conflict) return; let js; try { js = snap(); } catch(e){ return; }
        if(js === S.lastJson) return;
        fetch(`/api/characters/${CHAR}`, { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': API.csrf },
          body: JSON.stringify({ version: S.version, data: JSON.parse(js) }) });
      });
    } else if(DM_MODE){
      let campName = (S.me.campaigns || []).find(c => c.id === campaignId)?.name;
      if(!campName && campaignId){ try { const c = await API.get(`/api/campaigns/${campaignId}`); campName = c.name; } catch(e){} }
      S.campaignName = campName || (campaignId ? `Campaign #${campaignId}` : 'DM');
      document.getElementById('sbTitle').textContent = `🎲 DM table · ${S.campaignName}`;
      status('☁ campaign encounters stored on the server');
    } else { updateAll(); status('No character – changes are not saved to the server'); }
  }
  S.ready = start();
  S.ready.catch(e => { console.error(e); status('⚠ ' + e.message, true); });
})();
