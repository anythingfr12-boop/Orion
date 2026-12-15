'use strict';
const crypto = require('crypto');
// In-memory session store shared by the dashboard server and the access-key code (instant revoke).
const sessions = new Map();     // sid -> session

const newSid = () => crypto.randomBytes(32).toString('hex');
function closeStreams(s, why) {
  for (const res of s.streams ?? []) { try { res.write(`event: ${why}\ndata: {}\n\n`); res.end(); } catch { /* socket already gone */ } }
  s.streams?.clear();
}
function killKey(keyId) { for (const [sid, s] of sessions) if (s.keyId === keyId) { closeStreams(s, 'revoked'); sessions.delete(sid); } }
function killAll()      { sessions.clear(); }
setInterval(() => { const now = Date.now(); for (const [k, s] of sessions) if (s.expires < now) sessions.delete(k); }, 300_000).unref();

module.exports = { sessions, newSid, killKey, killAll, closeStreams };
