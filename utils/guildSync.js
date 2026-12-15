// ─────────────────────────────────────────────────────────────────────────────
//   utils/guildSync.js — two-way "instant sync"
//   Any change to a guild's settings (dashboard OR a bot command like /setprefix)
//   → clears the in-memory caches and pushes a live update to open dashboards.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const pending = new Map();   // guildId -> { by, tab, at }   (set by the dashboard right before it writes)
const timers  = new Map();   // guildId -> debounce timer

function mark(guildId, info) { pending.set(guildId, { ...info, at: Date.now() }); }

function changed(guildId, kind = 'config') {
  if (!guildId || typeof guildId !== 'string') return;
  try {
    require('./guildConfig').invalidateConfig(guildId);
    require('./permissions').invalidatePermCache(guildId);
  } catch { /* during startup */ }
  clearTimeout(timers.get(guildId));
  timers.set(guildId, setTimeout(() => {
    timers.delete(guildId);
    const m = pending.get(guildId); pending.delete(guildId);
    const fresh = m && Date.now() - m.at < 10_000 ? m : { by: 'a bot command', tab: null };
    try { require('../dashboard/bus').emitGuild(guildId, { type: kind, by: fresh.by, tab: fresh.tab }); } catch { /* ignore */ }
  }, 300));
}

/** Attach to a mongoose schema (must run BEFORE the model is compiled). */
function attach(schema, kind) {
  const fromQuery = function () { changed(this.getFilter?.()?.guildId, kind); };
  for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndDelete', 'deleteOne', 'replaceOne'])
    schema.post(op, fromQuery);
  schema.post('save', doc => changed(doc?.guildId, kind));
}
module.exports = { mark, changed, attach };
