// ─────────────────────────────────────────────────────────────────────────────
//   schedulers/expiry.js — DB-backed expiry for temp bans and timed mutes
//   Polls every 30s. Survives restarts and has no setTimeout size limit.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const Warning = require('../models/Warning');
const Guild   = require('../models/Guild');
const PendingRole = require('../models/PendingRole');
const logger  = require('../utils/logger');

async function processDue(client) {
  const due = await Warning.find({
    active: true,
    type: { $in: ['tempban', 'mute'] },
    expiresAt: { $ne: null, $lte: new Date() },
  }).limit(100);

  for (const rec of due) {
    try {
      const guild = client.guilds.cache.get(rec.guildId);
      if (!guild) continue;                       // bot not in guild right now; retry later

      if (rec.type === 'tempban') {
        await guild.bans.remove(rec.userId, 'Temp ban expired').catch(() => {});
      } else {
        const g    = await Guild.findOne({ guildId: rec.guildId }, 'muteRoleId').lean();
        const role = g?.muteRoleId && guild.roles.cache.get(g.muteRoleId);
        const member = role && await guild.members.fetch(rec.userId).catch(() => null);
        if (member) await member.roles.remove(role, 'Mute expired').catch(() => {});
      }
      rec.active = false;
      await rec.save();
    } catch (err) {
      logger.error(`[Expiry] Failed processing ${rec._id}`, err);
    }
  }
}

async function processPendingRoles(client) {
  const due = await PendingRole.find({ runAt: { $lte: new Date() } }).limit(100);
  for (const p of due) {
    try {
      const guild  = client.guilds.cache.get(p.guildId);
      if (!guild) continue;
      const member = await guild.members.fetch(p.userId).catch(() => null);
      const role   = guild.roles.cache.get(p.roleId);
      if (member && role && role.position < guild.members.me.roles.highest.position)
        await member.roles.add(role, 'Delayed autorole').catch(() => {});
      await p.deleteOne();
    } catch (err) { logger.error('[Autoroles] delayed role failed', err); }
  }
}

let lastPurge = 0;
async function purgeLeftGuilds(client) {
  if (Date.now() - lastPurge < 6 * 3600_000) return;
  lastPurge = Date.now();
  const cutoff = new Date(Date.now() - 30 * 86_400_000);
  const old = await Guild.find({ leftAt: { $ne: null, $lte: cutoff } }, 'guildId').lean();
  for (const g of old) {
    if (client.guilds.cache.has(g.guildId)) { await Guild.updateOne({ guildId: g.guildId }, { $set: { leftAt: null } }); continue; }
    const n = await require('../utils/guildData').purgeGuild(g.guildId);
    logger.info(`[Privacy] Purged ${n} records for guild ${g.guildId} (left > 30 days ago)`);
  }
}

function startExpiryScheduler(client) {
  const run = () => Promise.all([processDue(client), processPendingRoles(client), purgeLeftGuilds(client)]).catch(err => logger.error('[Expiry] tick failed', err));
  run();
  setInterval(run, 30_000);
  logger.info('[Expiry] Temp-ban / timed-mute scheduler started');
}

module.exports = { startExpiryScheduler };
