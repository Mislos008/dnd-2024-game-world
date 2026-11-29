// ════════════════════════════════════════════════════════════════
// PERMISSIONS – who may do what (checked on the server on EVERY request)
// ════════════════════════════════════════════════════════════════
const { db } = require('./db');

function memberRole(userId, campaignId){
  const r = db.prepare('SELECT role FROM campaign_members WHERE campaign_id = ? AND user_id = ?').get(campaignId, userId);
  return r ? r.role : null;
}
const isAdmin = u => u && u.role === 'admin';
const canReadCampaign = (u, cid) => isAdmin(u) || !!memberRole(u.id, cid);
const isDM = (u, cid) => isAdmin(u) || memberRole(u.id, cid) === 'dm';

// Character: the owner edits; the campaign DM and admin read (the DM may also edit – e.g. HP during play)
function characterAccess(u, ch){
  if(!ch) return { read: false, write: false };
  if(isAdmin(u) || ch.owner_id === u.id) return { read: true, write: true, owner: ch.owner_id === u.id };
  if(ch.campaign_id && memberRole(u.id, ch.campaign_id) === 'dm') return { read: true, write: true, dm: true };
  return { read: false, write: false };
}
function forbidden(res, msg){ return res.status(403).json({ error: msg || 'You do not have permission to do this.' }); }

module.exports = { memberRole, isAdmin, canReadCampaign, isDM, characterAccess, forbidden };
