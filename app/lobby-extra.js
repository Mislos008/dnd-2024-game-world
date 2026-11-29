// ════════════════════════════════════════════════════════════════
// LOBBY – campaign log, shared inventory, campaign export/import, admin overview
// ════════════════════════════════════════════════════════════════
(function(){
  const box = () => { let el = document.getElementById('campArea'); if(!el){ el = document.createElement('div'); el.id = 'campArea'; document.getElementById('dmArea').insertAdjacentElement('beforebegin', el); } return el; };

  // buttons for each campaign
  const _loadCamps = loadCamps;
  loadCamps = async function(){
    await _loadCamps();
    const list = await API.get('/api/campaigns');
    const blocks = document.querySelectorAll('#camps > div');
    list.forEach((c, i) => {
      const b = blocks[i]; if(!b) return;
      b.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:.4rem;">
        <button class="btn small" onclick="openJournal(${c.id}, ${esc(JSON.stringify(c.name))}, ${c.role === 'dm' || ME.user.role === 'admin'})">📖 Log</button>
        <button class="btn small" onclick="openParty(${c.id}, ${esc(JSON.stringify(c.name))})">🎒 Party inventory</button>
        ${c.role === 'dm' ? `<a class="btn small" href="/api/campaigns/${c.id}/export" download>⬇ Export campaign</a><button class="btn small" onclick="importCampaign(${c.id})">⬆ Import</button>` : ''}</div>`);
    });
  };

  // ── Campaign log ──────────────────────────────────────────────
  window.openJournal = async function(cid, name, isDM){
    const notes = await API.get(`/api/campaigns/${cid}/notes`);
    box().innerHTML = `<div class="card"><h2>📖 Log – ${esc(name)} <button class="btn small" onclick="document.getElementById('campArea').innerHTML=''">✕</button></h2>
      ${isDM ? `<form onsubmit="saveNote(event, ${cid}, ${esc(JSON.stringify(name))})" style="margin-bottom:.8rem;">
        <input type="hidden" id="noteId"><label>Title</label><input id="noteTitle" required maxlength="120" placeholder="e.g. Session 3 – Castle on the Cliff">
        <label>Text</label>${richBox('id="noteBody" style="min-height:110px;"', '', false, { ph: 'Session notes…' })}
        <div class="row" style="margin-top:.4rem;"><label style="margin:0;display:flex;gap:.3rem;align-items:center;text-transform:none;font-family:inherit;font-size:.95rem;letter-spacing:0;"><input type="checkbox" id="noteShared" style="width:auto;"> visible to players</label>
          <button class="btn primary">💾 Save entry</button><button class="btn" type="button" onclick="document.getElementById('noteId').value='';document.getElementById('noteTitle').value='';document.getElementById('noteBody').innerHTML='';document.getElementById('noteShared').checked=false;">New</button></div></form>` : '<p class="muted">Entries the DM shares with the players.</p>'}
      ${notes.map(n => `<div style="border-top:1px solid var(--borderl);padding:.5rem 0;">
        <div class="row"><strong class="grow">${esc(n.title)}</strong>${isDM ? `<span class="tag">${n.shared ? 'shared' : 'DM only'}</span>
          <button class="btn small" onclick='editNote(${JSON.stringify({ id: n.id, title: n.title, body: n.body, shared: n.shared }).replace(/'/g, "&#39;")})'>✎</button>
          <button class="btn small danger" onclick="delNote(${cid}, ${n.id}, ${esc(JSON.stringify(name))})">✕</button>` : ''}<span class="muted">${fmtDate(n.updatedAt)}</span></div>
        <div style="white-space:pre-wrap;margin-top:.3rem;">${fmtRich(n.body)}</div></div>`).join('') || '<p class="muted">No entries yet.</p>'}</div>`;
    { const el = box(); if(el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth' }); }
  };
  window.editNote = function(n){ document.getElementById('noteId').value = n.id; document.getElementById('noteTitle').value = n.title; document.getElementById('noteBody').innerHTML = fmtRich(n.body); document.getElementById('noteShared').checked = n.shared; document.getElementById('noteTitle').focus(); };
  window.saveNote = async function(e, cid, name){
    e.preventDefault(); const id = document.getElementById('noteId').value;
    const body = { title: document.getElementById('noteTitle').value, body: fromRich(document.getElementById('noteBody')), shared: document.getElementById('noteShared').checked };
    try { if(id) await API.put(`/api/campaigns/${cid}/notes/${id}`, body); else await API.post(`/api/campaigns/${cid}/notes`, body); openJournal(cid, name, true); } catch(x){ alert(x.message); }
  };
  window.delNote = async function(cid, id, name){ if(!confirm('Delete entry?')) return; await API.del(`/api/campaigns/${cid}/notes/${id}`); openJournal(cid, name, true); };

  // ── Shared party inventory ────────────────────────────────────
  window.openParty = async function(cid, name){
    const items = await API.get(`/api/campaigns/${cid}/party`);
    box().innerHTML = `<div class="card"><h2>🎒 Party inventory – ${esc(name)} <button class="btn small" onclick="document.getElementById('campArea').innerHTML=''">✕</button></h2>
      <form class="row" onsubmit="addParty(event, ${cid}, ${esc(JSON.stringify(name))})" style="margin-bottom:.6rem;">
        <input id="pName" class="grow" required maxlength="120" placeholder="Item (e.g. Potion of Healing, gold in GP)">
        <input id="pQty" type="number" min="1" value="1" style="width:80px;"><input id="pNote" maxlength="300" placeholder="note" style="width:200px;"><button class="btn primary">+ Add</button></form>
      <table><tr><th>Item</th><th>Qty</th><th>Note</th><th>Last change</th><th></th></tr>
      ${items.map(it => `<tr><td><strong>${esc(it.name)}</strong></td><td>${it.qty}</td><td class="muted">${esc(it.note)}</td><td class="muted">${esc(it.addedBy || '')} · ${fmtDate(it.updatedAt)}</td>
        <td style="white-space:nowrap;"><button class="btn small" onclick="partyQty(${cid}, ${it.id}, ${it.qty + 1}, ${esc(JSON.stringify(name))})">+1</button>
          <button class="btn small" onclick="partyQty(${cid}, ${it.id}, ${it.qty - 1}, ${esc(JSON.stringify(name))})">−1</button>
          <button class="btn small danger" onclick="if(confirm('Remove the whole entry?'))partyQty(${cid}, ${it.id}, 0, ${esc(JSON.stringify(name))})">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">The inventory is empty.</td></tr>'}</table>
      <p class="muted">The whole party can see and edit this. Every change is recorded in the change log.</p></div>`;
    { const el = box(); if(el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth' }); }
  };
  window.addParty = async function(e, cid, name){ e.preventDefault(); try { await API.post(`/api/campaigns/${cid}/party`, { name: document.getElementById('pName').value, qty: parseInt(document.getElementById('pQty').value) || 1, note: document.getElementById('pNote').value }); openParty(cid, name); } catch(x){ alert(x.message); } };
  window.partyQty = async function(cid, id, qty, name){ try { await API.patch(`/api/campaigns/${cid}/party/${id}`, { qty: Math.max(0, qty) }); openParty(cid, name); } catch(x){ alert(x.message); } };

  // ── Campaign import ───────────────────────────────────────────
  window.importCampaign = function(cid){
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json';
    f.onchange = async () => {
      const file = f.files[0]; if(!file) return; if(file.size > 30 * 1024 * 1024) return alert('The file is larger than 30 MB.');
      let d; try { d = JSON.parse(await file.text()); } catch(e){ return alert('The file is not valid JSON.'); }
      if(d.format !== 'dnd-campaign') return alert('This is not a campaign export.');
      if(!confirm(`Import into the campaign: ${d.content?.length || 0} content entries, ${d.images?.length || 0} images, ${d.encounters?.length || 0} encounters, ${d.notes?.length || 0} log entries, ${d.party?.length || 0} items?\nExisting content entries with the same key will be overwritten.`)) return;
      try { const r = await API.post(`/api/campaigns/${cid}/import`, d); alert('Import done: ' + Object.entries(r.stats).map(([k, v]) => `${k} ${v}`).join(', ')); }
      catch(x){ alert('Import failed: ' + x.message); }
    };
    f.click();
  };

  // ── Admin: overview and image cleanup ─────────────────────────
  const _loadAdmin = loadAdmin;
  loadAdmin = async function(){
    await _loadAdmin();
    const s = await API.get('/api/admin/stats'); const kb = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' kB';
    const card = document.querySelector('#adminArea .card'); if(!card) return;
    card.querySelector('h2').insertAdjacentHTML('afterend', `<div class="row" style="gap:1.2rem;margin-bottom:.8rem;font-size:.95rem;">
      <span>👥 ${s.users} users (${s.activeUsers30d} active in 30 days)</span><span>🏰 ${s.campaigns} campaigns</span><span>🧙 ${s.characters} characters</span>
      <span>📚 content: ${s.content.map(c => `${c.k} ${c.n}`).join(', ')}</span><span>🖼 ${s.images} images (${kb(s.imagesBytes)})</span><span>📖 ${s.notes} log entries</span>
      <span>🔑 ${s.sessions} sessions</span><span>💾 database ${kb(s.dbBytes)}</span>
      <button class="btn small" onclick="cleanupImages()">🧹 Unused images</button></div>`);
  };
  window.cleanupImages = async function(){
    const r = await API.post('/api/admin/images/cleanup');
    if(!r.unused) return alert('No unused images.');
    if(!confirm(`Unused images: ${r.unused} (${Math.round(r.bytes / 1024)} kB). They are not in any content, encounter or character. Delete?`)) return;
    const d = await API.post('/api/admin/images/cleanup?apply=1'); alert(`Deleted: ${d.unused}`); loadAdmin();
  };
})();
