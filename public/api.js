// Shared helper for API calls (CSRF token, errors, redirect to login)
const API = {
  csrf: null,
  async req(method, url, body){
    const headers = { 'Accept': 'application/json' };
    if(body !== undefined) headers['Content-Type'] = 'application/json';
    if(API.csrf && method !== 'GET') headers['X-CSRF-Token'] = API.csrf;
    const r = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    let j = null; try { j = await r.json(); } catch(e){}
    if(r.status === 401 && !url.startsWith('/api/auth/login')){ location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); throw new Error('Not logged in'); }
    if(r.status === 403 && j && j.mustChangePassword && location.pathname !== '/app/' && location.pathname !== '/app/lobby.html'){ location.href = '/app/'; throw new Error(j.error); }
    if(!r.ok){ const e = new Error((j && j.error) || `Error ${r.status}`); e.status = r.status; e.data = j; throw e; }
    return j;
  },
  get(u){ return API.req('GET', u); }, post(u, b){ return API.req('POST', u, b || {}); },
  put(u, b){ return API.req('PUT', u, b); }, patch(u, b){ return API.req('PATCH', u, b); }, del(u){ return API.req('DELETE', u); },
  async me(){ const m = await API.get('/api/auth/me'); API.csrf = m.csrf; return m; },
  async logout(){ try { await API.post('/api/auth/logout'); } finally { location.href = '/login.html'; } }
};
// Safe insertion of text into HTML (protection against code injection)
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
function fmtDate(t){ return t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '—'; }

// Text formatting with support for Enter (\n -> <br>) and bold (<b>...</b> or **...**)
function fmtRich(s){
  if(s == null || s === '') return '';
  let out = String(s)
    .replace(/\u200B/g, '')
    .replace(/<\s*\/?\s*(?:b|strong)\s*>/gi, m => m.includes('/') ? '\u0001/b\u0002' : '\u0001b\u0002')
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/\u0001(\/?b)\u0002/g, '<$1>')
    .replace(/\r?\n/g, '<br>');
  if(out.endsWith('<br>')) out += '\u200B';
  return out;
}
function stripRich(s){
  if(s == null) return '';
  return String(s).replace(/\u200B/g, '').replace(/<\s*br\s*\/?\s*>/gi, '\n').replace(/<\s*\/?\s*(?:b|strong)\s*>/gi, '').replace(/\*\*([^*\n]+)\*\*/g, '$1');
}
function fromRich(el){
  if(!el) return '';
  function walk(node){
    let out = '';
    const kids = node.childNodes;
    for(let i = 0; i < kids.length; i++){
      const c = kids[i];
      if(c.nodeType === 3){
        out += c.nodeValue.replace(/\u200B/g, '');
      } else if(c.nodeType === 1){
        const tag = c.tagName;
        if(tag === 'BR'){
          out += '\n';
        } else {
          const isBlock = (tag === 'DIV' || tag === 'P');
          if(isBlock && out.length > 0 && !out.endsWith('\n')) out += '\n';
          const isBold = (tag === 'B' || tag === 'STRONG' || (c.style && (c.style.fontWeight === 'bold' || parseInt(c.style.fontWeight) >= 600)));
          const inner = walk(c);
          if(isBold && inner){
            out += inner.split('\n').map(part => part ? `<b>${part}</b>` : '').join('\n');
          } else {
            out += inner;
          }
        }
      }
    }
    return out;
  }
  return walk(el).replace(/<\/b><b>/g, '').replace(/\r/g, '');
}
function rtInBold(node, root){
  let cur = node && (node.nodeType === 3 ? node.parentNode : node);
  while(cur && cur !== root){
    if(cur.nodeType === 1 && (cur.tagName === 'B' || cur.tagName === 'STRONG' || (cur.style && (cur.style.fontWeight === 'bold' || parseInt(cur.style.fontWeight) >= 600)))) return cur;
    cur = cur.parentNode;
  }
  return null;
}
function rtSyncBtn(ed){
  if(!ed) return;
  const wrap = ed.closest('.rt-wrap') || ed.closest('.panel') || ed.closest('.field');
  const btn = wrap && wrap.querySelector('.rt-btn');
  if(!btn) return;
  let on = false;
  try {
    const sel = window.getSelection();
    if(sel && sel.rangeCount && ed.contains(sel.anchorNode)){
      on = !!rtInBold(sel.anchorNode, ed) || document.queryCommandState('bold');
    }
  } catch(x){}
  btn.classList.toggle('on', !!on);
}
function rtBold(e, btn){
  if(e) e.preventDefault();
  const wrap = btn.closest('.rt-wrap') || btn.closest('.panel') || btn.closest('.field');
  const ed = wrap && wrap.querySelector('.rt-ed, .text-area-in[contenteditable="true"]');
  if(!ed || ed.getAttribute('contenteditable') !== 'true') return;
  const sel = window.getSelection();
  if(!sel) return;
  if(!sel.rangeCount || !ed.contains(sel.anchorNode)){
    ed.focus();
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  const r = sel.getRangeAt(0);
  if(!r.collapsed){
    document.execCommand('bold', false, null);
  } else {
    const boldAnc = rtInBold(sel.anchorNode, ed);
    const wantBold = !btn.classList.contains('on');
    if(wantBold && !boldAnc){
      const b = document.createElement('b');
      const zw = document.createTextNode('\u200B');
      b.appendChild(zw);
      r.insertNode(b);
      const nr = document.createRange();
      nr.setStart(zw, 1);
      nr.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nr);
    } else if(!wantBold && boldAnc){
      const afterRange = document.createRange();
      afterRange.setStart(r.startContainer, r.startOffset);
      afterRange.setEndAfter(boldAnc.lastChild || boldAnc);
      const tailTxt = afterRange.toString().replace(/\u200B/g, '');
      let tailB = null;
      if(tailTxt){
        const frag = afterRange.extractContents();
        tailB = document.createElement('b');
        tailB.appendChild(frag);
      } else {
        afterRange.deleteContents();
      }
      const zw = document.createTextNode('\u200B');
      if(tailB) boldAnc.after(zw, tailB);
      else boldAnc.after(zw);
      if(!boldAnc.textContent.replace(/\u200B/g, '')) boldAnc.remove();
      const nr = document.createRange();
      nr.setStart(zw, 1);
      nr.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nr);
    } else {
      document.execCommand('bold', false, null);
    }
    btn.classList.toggle('on', wantBold);
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  rtSyncBtn(ed);
  ed.dispatchEvent(new Event('input', { bubbles: true }));
}
function rtKey(e, ed){
  if((e.key === 'b' || e.key === 'B') && (e.ctrlKey || e.metaKey)){
    e.preventDefault();
    const wrap = ed.closest('.rt-wrap') || ed.closest('.panel') || ed.closest('.field');
    const btn = wrap && wrap.querySelector('.rt-btn');
    if(btn) rtBold(e, btn);
    return;
  }
  if(e.key === 'Backspace'){
    const sel = window.getSelection();
    if(sel && sel.rangeCount && sel.isCollapsed){
      const r = sel.getRangeAt(0);
      if(r.startContainer.nodeType === 3 && r.startOffset > 0 && r.startContainer.nodeValue[r.startOffset - 1] === '\u200B'){
        const v = r.startContainer.nodeValue;
        r.startContainer.nodeValue = v.slice(0, r.startOffset - 1) + v.slice(r.startOffset);
        r.setStart(r.startContainer, r.startOffset - 1);
        r.collapse(true);
      }
    }
    setTimeout(() => rtSyncBtn(ed), 0);
    return;
  }
  if(e.key === 'Enter'){
    e.preventDefault();
    e.stopPropagation();
    const sel = window.getSelection();
    if(!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    r.deleteContents();
    const br = document.createElement('br');
    r.insertNode(br);
    const zw = document.createTextNode('\u200B');
    br.after(zw);
    const nr = document.createRange();
    nr.setStart(zw, 1);
    nr.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nr);
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    rtSyncBtn(ed);
  }
}
function rtPaste(e, ed){
  e.preventDefault();
  const txt = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
  const sel = window.getSelection();
  if(!sel || !sel.rangeCount) return;
  const r = sel.getRangeAt(0);
  r.deleteContents();
  const lines = txt.replace(/\r\n/g, '\n').split('\n');
  const frag = document.createDocumentFragment();
  let lastNode = null;
  lines.forEach((line, idx) => {
    if(idx > 0){ const br = document.createElement('br'); frag.appendChild(br); lastNode = br; }
    if(line){ const tn = document.createTextNode(line); frag.appendChild(tn); lastNode = tn; }
  });
  if(lastNode && lastNode.nodeName === 'BR'){
    const zw = document.createTextNode('\u200B'); frag.appendChild(zw); lastNode = zw;
  }
  r.insertNode(frag);
  if(lastNode){ r.setStartAfter(lastNode); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
  ed.dispatchEvent(new Event('input', { bubbles: true }));
}
function richBox(attr, val, ro, { compact = false, ph = '' } = {}){
  const html = fmtRich(val ?? '');
  return `<div class="rt-wrap ${ro ? 'ro' : ''} ${compact ? 'compact' : ''}">
    ${ro ? '' : `<div class="rt-bar"><button type="button" class="rt-btn" onmousedown="rtBold(event, this)" title="Toggle bold (Ctrl+B)"><b>B</b> Bold</button>${compact ? '' : '<span class="rt-hint">Enter = new line · B = bold</span>'}</div>`}
    <div class="rt-ed ${compact ? 'compact' : ''}" contenteditable="${ro ? 'false' : 'true'}" ${attr} data-ph="${esc(ph)}"
      onkeydown="rtKey(event, this)" onpaste="rtPaste(event, this)" onkeyup="rtSyncBtn(this)" onmouseup="rtSyncBtn(this)" onfocus="rtSyncBtn(this)">${html}</div>
  </div>`;
}

// Constant "Powered by Mislos" badge on every page
(function(){
  function injectMislosBadge(){
    const topBrand = document.querySelector('.topbar .brand');
    if(topBrand && !document.getElementById('mislos-top')){
      const s = document.createElement('span');
      s.id = 'mislos-top';
      s.style.cssText = 'font-size:.72rem;font-weight:600;color:#c9b48a;margin-left:.6rem;letter-spacing:.06em;opacity:.9;';
      s.innerHTML = '· Powered by <strong style="color:#e0b84a;">Mislos</strong>';
      topBrand.appendChild(s);
    }
    if(!document.getElementById('mislos-badge')){
      const hasDiceBar = !!document.getElementById('dice-bar');
      const b = document.createElement('div');
      b.id = 'mislos-badge';
      b.className = 'no-print';
      b.style.cssText = `position:fixed;right:14px;bottom:${hasDiceBar ? '62px' : '10px'};z-index:940;pointer-events:none;font-family:'Cinzel',Georgia,serif;font-size:11px;letter-spacing:.08em;color:#e0b84a;background:rgba(26,18,8,0.88);border:1px solid #b8862b;border-radius:14px;padding:3px 10px;box-shadow:0 2px 10px rgba(0,0,0,0.45);`;
      b.innerHTML = '⚡ Powered by <strong style="color:#fff;">Mislos</strong>';
      document.body.appendChild(b);
    }
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectMislosBadge);
  else injectMislosBadge();
})();

// App (PWA): the service worker lets you "install" Game World on a phone or PC
if('serviceWorker' in navigator){
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
