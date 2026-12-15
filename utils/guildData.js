// ─────────────────────────────────────────────────────────────────────────────
//   utils/guildData.js — delete everything stored about one server
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const mongoose = require('mongoose');
const MODELS = ['Guild', 'TicketPanel', 'Ticket', 'Warning', 'Giveaway', 'User', 'UserActivity', 'UserMention', 'MsgCount', 'MsgDaily', 'PendingRole', 'DashLog'];

async function purgeGuild(guildId) {
  let deleted = 0;
  for (const name of MODELS) {
    const m = mongoose.models[name];
    if (m) deleted += (await m.deleteMany({ guildId })).deletedCount ?? 0;
  }
  const AccessKey = mongoose.models.AccessKey;                     // keys scoped to this server lose it
  if (AccessKey) await AccessKey.updateMany({ guildIds: guildId }, { $pull: { guildIds: guildId } });
  return deleted;
}
module.exports = { purgeGuild, MODELS };
