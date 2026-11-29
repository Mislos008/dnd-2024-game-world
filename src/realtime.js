// ════════════════════════════════════════════════════════════════
// LIVE CONNECTION DURING PLAY (WebSocket) – replaces PeerJS
//  • only a logged-in user (session cookie) from our own site (Origin) can connect
//  • room = campaign; the DM must be the campaign's DM, a player must own a character in the campaign
//  • the server checks message type, size and rate, and fills in WHO sent the message itself
// ════════════════════════════════════════════════════════════════
const { WebSocketServer } = require('ws');
const { db, now, audit } = require('./db');
const A = require('./access');
const S = require('./security');

const MAX_PAYLOAD = 600 * 1024;          // encounter with enemy images
const RATE = { perSec: 15, burst: 40 };  // token bucket per connection
const MAX_SOCKETS_PER_USER = 6;

const rooms = new Map();                 // campaignId → Set<socket>
const PLAYER_TO_DM = new Set(['SNAPSHOT', 'PLAYER_INIT', 'PLAYER_HIT', 'PLAYER_ROLL']);
const DM_TO_PLAYER = new Set(['DM_DROP', 'DM_ENCOUNTER', 'DM_HP', 'DM_COND', 'DM_COMPANION', 'DM_GOLD', 'DM_XP', 'DM_LEVELUP']);

function userFromRequest(req){
  const raw = req.headers.cookie || '';
  let sid = null;
  for(const part of raw.split(';')){ const [k, ...v] = part.trim().split('='); if(k === S.COOKIE) sid = decodeURIComponent(v.join('=')); }
  if(!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
  const r = db.prepare(`SELECT u.id, u.username, u.display_name, u.role, u.disabled, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`).get(sid);
  if(!r || r.disabled || r.expires_at < now()) return null;
  return { id: r.id, username: r.username, displayName: r.display_name, role: r.role };
}
function originOk(req){
  const origin = req.headers.origin; if(!origin) return false;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try { return new URL(origin).host === host; } catch(e){ return false; }
}
function reject(socket, code, msg){
  socket.write(`HTTP/1.1 ${code} ${msg}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); socket.destroy();
}
const send = (ws, obj) => { if(ws.readyState === 1) ws.send(JSON.stringify(obj)); };
function roomOf(cid){ if(!rooms.has(cid)) rooms.set(cid, new Set()); return rooms.get(cid); }
function presence(cid){
  const list = [...roomOf(cid)].filter(w => w.ctx.role === 'player').map(w => ({ slot: w.ctx.slot, charName: w.ctx.charName, user: w.ctx.user.displayName }));
  for(const w of roomOf(cid)) if(w.ctx.role === 'dm') send(w, { t: 'presence', players: list });
}

function attach(server){
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false });

  server.on('upgrade', (req, socket, head) => {
    let url; try { url = new URL(req.url, 'http://x'); } catch(e){ return reject(socket, 400, 'Bad Request'); }
    if(url.pathname !== '/ws') return reject(socket, 404, 'Not Found');
    if(!originOk(req)) return reject(socket, 403, 'Forbidden');
    const user = userFromRequest(req); if(!user) return reject(socket, 401, 'Unauthorized');
    const cid = parseInt(url.searchParams.get('campaign'), 10);
    if(!Number.isInteger(cid) || cid < 1) return reject(socket, 400, 'Bad Request');
    let ctx;
    if(url.searchParams.get('dm') === '1'){
      if(!A.isDM(user, cid)) return reject(socket, 403, 'Forbidden');
      ctx = { role: 'dm', cid, user, slot: 'DM' };
    } else {
      const charId = parseInt(url.searchParams.get('char'), 10);
      const ch = Number.isInteger(charId) ? db.prepare('SELECT id, owner_id, campaign_id, name FROM characters WHERE id = ?').get(charId) : null;
      if(!ch || ch.owner_id !== user.id || ch.campaign_id !== cid) return reject(socket, 403, 'Forbidden');
      ctx = { role: 'player', cid, user, charId: ch.id, slot: 'C' + ch.id, charName: ch.name };
    }
    const mine = [...wss.clients].filter(w => w.ctx && w.ctx.user.id === user.id).length;
    if(mine >= MAX_SOCKETS_PER_USER) return reject(socket, 429, 'Too Many Connections');
    wss.handleUpgrade(req, socket, head, ws => { ws.ctx = ctx; wss.emit('connection', ws); });
  });

  wss.on('connection', ws => {
    const ctx = ws.ctx; const room = roomOf(ctx.cid); room.add(ws);
    ws.isAlive = true; ws.tokens = RATE.burst; ws.last = now(); ws.strikes = 0;
    ws.on('pong', () => { ws.isAlive = true; });
    send(ws, { t: 'hello', role: ctx.role, slot: ctx.slot, campaignId: ctx.cid, dmOnline: [...room].some(w => w.ctx.role === 'dm') });
    if(ctx.role === 'dm') for(const w of room) if(w.ctx.role === 'player') send(w, { t: 'dm', online: true });
    presence(ctx.cid);

    ws.on('message', (raw, isBinary) => {
      // rate limiting
      const t = now(); ws.tokens = Math.min(RATE.burst, ws.tokens + (t - ws.last) / 1000 * RATE.perSec); ws.last = t;
      if(ws.tokens < 1){ if(++ws.strikes > 50){ audit(ctx.user.id, 'ws_flood', `camp:${ctx.cid}`, null, null); ws.close(1008, 'Too many messages'); } return; }
      ws.tokens -= 1;
      if(isBinary) return;
      let m; try { m = JSON.parse(raw.toString('utf8')); } catch(e){ return; }
      if(!m || typeof m !== 'object' || typeof m.t !== 'string' || !m.d || typeof m.d !== 'object' || Array.isArray(m.d)) return;
      const action = m.t === 'toDM' ? (m.d.action || 'SNAPSHOT') : m.d.action;

      if(ctx.role === 'player' && m.t === 'toDM'){
        if(!PLAYER_TO_DM.has(action)) return;
        // the server decides who sent the message – a player cannot impersonate someone else
        const d = Object.assign({}, m.d, { slot: ctx.slot });
        if(action === 'SNAPSHOT'){ delete d.action; d.charId = ctx.charId; if(typeof d.charName === 'string') ctx.charName = d.charName.slice(0, 60); }
        else d.charName = ctx.charName;
        for(const w of room) if(w.ctx.role === 'dm') send(w, { t: 'fromPlayer', d });
        return;
      }
      if(ctx.role === 'dm' && m.t === 'toPlayer'){
        if(!DM_TO_PLAYER.has(action)) return;
        const slot = typeof m.slot === 'string' ? m.slot : '';
        for(const w of room) if(w.ctx.role === 'player' && (slot === '*' || w.ctx.slot === slot)) send(w, { t: 'fromDM', d: m.d });
        return;
      }
    });
    ws.on('close', () => {
      room.delete(ws);
      if(ctx.role === 'dm' && ![...room].some(w => w.ctx.role === 'dm')) for(const w of room) send(w, { t: 'dm', online: false });
      presence(ctx.cid);
      if(!room.size) rooms.delete(ctx.cid);
    });
  });

  // drop dead connections
  const hb = setInterval(() => { for(const ws of wss.clients){ if(!ws.isAlive){ ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch(e){} } }, 30_000);
  hb.unref();
  return wss;
}

module.exports = { attach };
