// ════════════════════════════════════════════════════════════════
// LIVE CONNECTION VIA OUR OWN SERVER (WebSocket) – replaces PeerJS in the app
// The sheet originally sent messages through a PeerJS object (_peer / _dmPeer).
// Here we swap in a replacement with the same interface that sends via /ws.
// Players and the DM connect automatically by campaign – no room code or slots.
// ════════════════════════════════════════════════════════════════
(function(){
  const qs = new URLSearchParams(location.search);
  const CHAR = qs.get('char') ? Number(qs.get('char')) : null;
  const DM_MODE = qs.get('dm') === '1';
  const RT = { ws: null, slot: null, role: null, params: null, retry: 0, dmOnline: false, closedByUser: false, snapTimer: null };
  window.RT = RT;

  // ── UI: room code and slots not needed ────────────────────────
  function adaptToolbar(){
    ['roomCode','partySlot','shareBtn','stopBtn','peerStatus'].forEach(id => { const el = document.getElementById(id); if(el) el.style.display = 'none'; });
    document.querySelectorAll('button[onclick="openPartyDMView()"]').forEach(b => { if(!DM_MODE) b.style.display = 'none'; });
    const bar = document.getElementById('serverBar');
    if(bar && !document.getElementById('rtStatus')){
      const s = document.createElement('span'); s.id = 'rtStatus'; s.style.cssText = 'font-size:11px;padding:2px 8px;border-radius:10px;background:#3a2a10;color:#c9b48a;';
      bar.insertBefore(s, document.getElementById('sbStatus'));
    }
  }
  function rtStatus(txt, color){ const s = document.getElementById('rtStatus'); if(s){ s.textContent = txt; s.style.color = color || '#c9b48a'; } }

  // ── Connection ───────────────────────────────────────────────
  function wsSend(obj){ if(RT.ws && RT.ws.readyState === 1){ RT.ws.send(JSON.stringify(obj)); return true; } return false; }
  function connect(params){
    RT.params = params; RT.closedByUser = false;
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?' + params);
    RT.ws = ws;
    rtStatus('⏳ connecting…');
    ws.onopen = () => { RT.retry = 0; };
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch(e){ return; } onMessage(m); };
    ws.onclose = ev => {
      if(RT.ws !== ws) return;
      RT.ws = null;
      if(ev.code === 1008){ rtStatus('⛔ disconnected: ' + (ev.reason || 'rule violation'), '#ff8a80'); return; }
      if(RT.closedByUser) return;
      const wait = Math.min(15000, 1000 * Math.pow(2, RT.retry++));
      rtStatus(`🔴 connection lost – retrying in ${Math.round(wait / 1000)} s`, '#ff8a80');
      setTimeout(() => { if(!RT.ws && !RT.closedByUser) connect(RT.params); }, wait);
    };
  }
  function onMessage(m){
    if(m.t === 'hello'){
      RT.slot = m.slot; RT.role = m.role; RT.dmOnline = !!m.dmOnline;
      if(m.role === 'dm'){ rtStatus('🟢 DM table online', '#7dff7d'); }
      else { rtStatus(RT.dmOnline ? '🟢 DM online' : '🟡 waiting for DM', RT.dmOnline ? '#7dff7d' : '#e0b84a'); sendSnapshotNow(); }
      return;
    }
    if(m.t === 'dm'){ RT.dmOnline = m.online; rtStatus(m.online ? '🟢 DM online' : '🟡 DM is offline', m.online ? '#7dff7d' : '#e0b84a'); if(m.online){ showToast('🎲 The DM has connected.'); sendSnapshotNow(); } return; }
    if(m.t === 'presence'){
      const list = m.players || [];
      const n = list.length;
      rtStatus(`🟢 DM table online · players: ${n}`, '#7dff7d');
      if(RT.role === 'dm' && typeof _playerData === 'object' && _playerData){
        const activeSlots = new Set(list.map(p => p.slot));
        let changed = false;
        for(const s of Object.keys(_playerData)){
          if(!activeSlots.has(s)){ delete _playerData[s]; changed = true; }
        }
        if(changed && typeof renderDMOverlay === 'function') renderDMOverlay();
      }
      return;
    }
    if(m.t === 'fromDM' && m.d){
      const a = m.d.action;
      if(a === 'DM_DROP') handleIncomingDrop(m.d);
      else if(a === 'DM_ENCOUNTER') handleEncounterUpdate(m.d);
      else if(a === 'DM_HP') handleDmHp(m.d);
      else if(a === 'DM_COND') handleDmCond(m.d);
      else if(a === 'DM_COMPANION') handleDmCompanion(m.d);
      else if(['DM_GOLD','DM_XP','DM_LEVELUP'].includes(a)) handleDmReward(m.d);
      return;
    }
    if(m.t === 'fromPlayer' && m.d && RT.role === 'dm'){ dmHandleData(m.d); }
  }

  // ── PeerJS object replacement (same interface, sends via WebSocket) ──
  function shimPeer(kind){
    return {
      destroyed: false, disconnected: false, on(){}, reconnect(){}, destroy(){ this.destroyed = true; },
      connect(id){
        const target = String(id).split('-').pop();
        return {
          on(ev, f){ if(ev === 'open') setTimeout(f, 0); },
          send(p){ if(kind === 'player') wsSend({ t: 'toDM', d: p }); else wsSend({ t: 'toPlayer', slot: target, d: p }); },
          close(){}
        };
      }
    };
  }
  function sendSnapshotNow(){ if(RT.role === 'player' && _peer) try { sendSnapshot('APP', RT.slot); } catch(e){} }

  // ── Player ────────────────────────────────────────────────────
  function startPlayer(campaignId){
    _peer = shimPeer('player');
    try { _dmSeen = true; } catch(e){}  // connection state is shown by rtStatus, not the original PeerJS messages
    getRoomCode = () => 'APP';
    getSlot = () => RT.slot || 'C' + CHAR;
    startSharing = () => {};             // the app shares automatically
    stopSharing = () => {};
    connect(`campaign=${campaignId}&char=${CHAR}`);
    clearInterval(RT.snapTimer);
    RT.snapTimer = setInterval(sendSnapshotNow, 3000);
  }

  // ── DM ────────────────────────────────────────────────────────
  async function startDM(campaignId){
    const campName = () => (window.SERVER && window.SERVER.campaignName) || ('Campaign #' + campaignId);
    getRoomCode = campName;
    let campChars = [];
    try { campChars = await API.get(`/api/campaigns/${campaignId}/characters`); } catch(e){}
    try { if(window.DMSTORE) await window.DMSTORE.init(campaignId); } catch(e){ showToast('⚠ Encounters from the server did not load: ' + e.message); }

    const _origRenderDM = renderDMOverlay;
    renderDMOverlay = function(){
      _origRenderDM();
      const overlay = document.getElementById('dm-party-overlay');
      if(!overlay || !_dmViewOpen) return;
      overlay.style.top = '36px';
      const hdr = overlay.children[0];
      if(hdr){
        const titleEl = hdr.firstElementChild;
        if(titleEl){
          titleEl.innerHTML = `🎲 DM table · Campaign: <span style="color:#fff;">${esc(campName())}</span>
            <span style="font-family:'Crimson Text',serif;font-size:13px;font-weight:400;color:#c9b48a;margin-left:10px;">(players join automatically when they open a character in this campaign)</span>`;
        }
        const closeBtn = hdr.querySelector('button:last-child');
        // rulebook (PDF) – the server serves it only to the DM; opens in a new tab so the DM table stays connected
        if(closeBtn && !hdr.querySelector('#dmBookBtn')){
          const bk = document.createElement('a');
          bk.id = 'dmBookBtn'; bk.href = '/app/book.html'; bk.target = '_blank'; bk.rel = 'noopener';
          bk.textContent = '📖 Rulebook';
          bk.style.cssText = "font-family:'Cinzel',serif;font-size:11px;font-weight:700;background:#1f4e79;color:#fff;border-radius:4px;padding:6px 12px;text-decoration:none;display:inline-flex;align-items:center;";
          closeBtn.parentElement.insertBefore(bk, closeBtn);
        }
        if(closeBtn){
          closeBtn.textContent = '← Game World (Close)';
          closeBtn.style.color = '#e0b84a';
          closeBtn.style.borderColor = '#b8862b';
          closeBtn.onclick = () => {
            RT.closedByUser = true;
            if(RT.ws) RT.ws.close(1000);
            location.href = '/app/';
          };
        }
      }
      const grid = overlay.children[1];
      if(grid && !Object.keys(_playerData || {}).length){
        const charListHtml = campChars.length
          ? `<div style="margin-top:14px;display:inline-block;text-align:left;background:#1a1208;border:1px solid #3a2a10;border-radius:8px;padding:10px 16px;max-width:560px;width:100%;">
              <div style="color:var(--gold);font-family:'Cinzel',serif;font-size:12px;font-weight:700;margin-bottom:6px;">🧙 Characters assigned to this campaign (${campChars.length}):</div>
              ${campChars.map(ch => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:4px 0;border-bottom:1px dotted #2a1f10;font-size:13px;">
                <span><strong style="color:#eee;">${esc(ch.name)}</strong> <span style="color:#888;">(${esc(ch.ownerName)})</span> ${ch.summary ? `<span style="color:#777;font-size:12px;">· ${esc(ch.summary)}</span>` : ''}</span>
                <span style="color:#777;font-size:11px;">⚪ offline</span>
              </div>`).join('')}
            </div>`
          : `<div style="margin-top:10px;color:#c9b48a;font-size:13px;">No character is assigned to this campaign yet. A player can assign a character to the campaign on the <strong>Game World</strong> main page.</div>`;
        grid.innerHTML = `<div style="color:#aaa;padding:28px 20px;text-align:center;grid-column:1/-1;font-size:14px;">
          <div style="font-family:'Cinzel',serif;color:var(--gold2);font-size:16px;font-weight:700;margin-bottom:6px;">⏳ Waiting for players to connect…</div>
          <div style="color:#888;font-size:13px;">No room code is needed in a campaign – the room is the campaign <strong>${esc(campName())}</strong> itself.<br>Players join here automatically as soon as they open their character assigned to this campaign in <strong>Game World</strong>.</div>
          ${charListHtml}
        </div>`;
      }
    };

    openPartyDMView = function(){
      const overlay = document.getElementById('dm-party-overlay');
      overlay.style.display = 'block'; overlay.style.top = '36px'; _dmViewOpen = true; _playerData = _playerData || {};
      _dmPeer = shimPeer('dm');
      if(!RT.ws) connect(`campaign=${campaignId}&dm=1`);
      renderDMOverlay();
    };
    openPartyDMView();
  }

  // ── Start after the character / campaign loads (bridge.js) ────
  async function start(){
    adaptToolbar();
    const S = window.SERVER; if(!S || !S.ready) return;
    try { await S.ready; } catch(e){ return; }
    if(DM_MODE && S.campaignId){ startDM(S.campaignId); return; }
    if(CHAR && S.campaignId && S.isOwner){ startPlayer(S.campaignId); return; }
    if(CHAR && S.campaignId){ rtStatus('👁 DM preview – no live connection'); return; }
    rtStatus(CHAR ? '⚪ character is not in a campaign – no DM connection' : '');
  }
  window.addEventListener('beforeunload', () => { RT.closedByUser = true; if(RT.ws) RT.ws.close(1000); });
  start();
})();
