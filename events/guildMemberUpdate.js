// events/guildMemberUpdate.js — role-change log + keep giveaway bonus entries honest
'use strict';
const Embed    = require('../utils/embedBuilder');
const modLog   = require('../utils/modLog');
const Giveaway = require('../models/Giveaway');
const { syncMember, refreshSoon } = require('../utils/giveawayHelper');
const { getConfig } = require('../utils/guildConfig');
const logger = require('../utils/logger');
const cfg    = require('../config/config');
const E      = cfg.EMOJIS;

module.exports = {
  name: 'guildMemberUpdate',
  async execute(client, oldMember, newMember) {
    if (!newMember?.guild) return;

    // oldMember can be a partial (not cached) → we cannot diff, so just re-check giveaways
    const canDiff = oldMember && !oldMember.partial && oldMember.roles?.cache;
    const added   = canDiff ? newMember.roles.cache.filter(r => !oldMember.roles.cache.has(r.id)) : null;
    const removed = canDiff ? oldMember.roles.cache.filter(r => !newMember.roles.cache.has(r.id)) : null;
    if (canDiff && !added.size && !removed.size) return;

    // ── 1. Role-change log ────────────────────────────────────────────────
    if (canDiff) {
      const fields = [{ name: `${E.mod} Member`, value: `<@${newMember.id}>\n\`${newMember.user.tag}\``, inline: true }];
      if (added.size)   fields.push({ name: `${E.success} Roles Added`, value: added.map(r => `<@&${r.id}>`).join(', '), inline: false });
      if (removed.size) fields.push({ name: `${E.error} Roles Removed`, value: removed.map(r => `<@&${r.id}>`).join(', '), inline: false });
      await modLog.sendLog(newMember.guild, Embed.log('Role Update', E.role, fields), 'memberRoles').catch(() => {});
    }

    // ── 2. Giveaway bonus-entry sync ──────────────────────────────────────
    if (newMember.user?.bot) return;
    try {
      if (!(await getConfig(newMember.guild.id)).modules.giveaways) return;
      const changed = canDiff ? new Set([...added.keys(), ...removed.keys()]) : null;
      const gwys = await Giveaway.find({
        guildId: newMember.guild.id, ended: false, dropGiveaway: false,
        'bonusRoles.0': { $exists: true }, entries: newMember.id,
      }, '_id bonusRoles').lean();
      for (const g of gwys) {
        if (changed && !g.bonusRoles.some(r => changed.has(r.roleId))) continue;
        if (await syncMember(newMember.guild, g._id, newMember)) refreshSoon(newMember.guild, g._id);
      }
    } catch (err) {
      logger.error('guildMemberUpdate bonus sync failed', err);
    }
  },
};
