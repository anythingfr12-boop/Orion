// ─────────────────────────────────────────────────────────────────────────────
//   modules/antiraid.js — join-flood detection + new-account filters
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const { EmbedBuilder } = require('discord.js');
const { getConfig } = require('../utils/guildConfig');
const modLog = require('../utils/modLog');
const logger = require('../utils/logger');
const E = require('../config/config').EMOJIS;

const joins = new Map();        // guildId -> timestamps
const raidUntil = new Map();    // guildId -> ms timestamp while raid mode is active
setInterval(() => { const now = Date.now(); for (const [g, t] of raidUntil) if (t < now) raidUntil.delete(g); for (const [g, a] of joins) if (!a.length || a[a.length - 1] < now - 300_000) joins.delete(g); }, 60_000).unref();

async function punish(member, action, reason) {
  const me = member.guild.members.me;
  if (action === 'alert' || member.id === member.guild.ownerId) return 'alerted';
  if (me.roles.highest.comparePositionTo(member.roles.highest) <= 0) return 'could not act (role too high)';
  try {
    if (action === 'ban')  { await member.ban({ reason: `Anti-raid: ${reason}` }); return 'banned'; }
    if (action === 'kick') { await member.kick(`Anti-raid: ${reason}`); return 'kicked'; }
  } catch (err) { logger.error('[AntiRaid] punish failed', err); }
  return 'failed';
}

async function alert(guild, title, fields, channelId) {
  const embed = new EmbedBuilder().setColor(0xed4245).setTitle(`${E.dash_warning} ${title}`).addFields(fields).setTimestamp();
  const ch = channelId && guild.channels.cache.get(channelId);
  if (ch?.isTextBased() && ch.permissionsFor(guild.members.me)?.has(['SendMessages', 'EmbedLinks'])) await ch.send({ embeds: [embed] }).catch(() => {});
  else await modLog.sendLog(guild, embed, 'antiraid');
}

/** @returns {Promise<boolean>} true if the member was removed (so welcome/autoroles should be skipped) */
async function handleJoin(member) {
  try {
    const conf = await getConfig(member.guild.id);
    if (!conf.modules.antiraid || member.user.bot) return false;
    const a = conf.antiraid, g = member.guild, now = Date.now();

    // 1) join-rate / raid mode
    let inRaid = (raidUntil.get(g.id) ?? 0) > now;
    if (a.rate.enabled) {
      const arr = (joins.get(g.id) ?? []).filter(t => now - t <= a.rate.seconds * 1000); arr.push(now); joins.set(g.id, arr);
      if (!inRaid && arr.length >= a.rate.joins) {
        raidUntil.set(g.id, now + a.rate.raidMinutes * 60_000); inRaid = true;
        await alert(g, 'Possible raid detected', [
          { name: 'Joins', value: `${arr.length} in ${a.rate.seconds}s`, inline: true },
          { name: 'Action', value: a.rate.action === 'alert' ? 'Alert only' : `${a.rate.action} new joiners for ${a.rate.raidMinutes} min`, inline: true }], a.alertChannelId);
      }
    }
    if (inRaid && a.rate.enabled) {
      const res = await punish(member, a.rate.action, 'raid mode');
      if (res === 'kicked' || res === 'banned') return true;
      return false;
    }

    // 2) account age / avatar filters
    const ageDays = (now - member.user.createdTimestamp) / 86_400_000;
    if (a.accountAge.enabled && ageDays < a.accountAge.days) {
      const res = await punish(member, a.accountAge.action, `account younger than ${a.accountAge.days}d`);
      await alert(g, 'New account blocked', [{ name: 'User', value: `${member.user.tag} (\`${member.id}\`)`, inline: true }, { name: 'Account age', value: `${ageDays.toFixed(1)} days`, inline: true }, { name: 'Result', value: res, inline: true }], a.alertChannelId);
      return res === 'kicked' || res === 'banned';
    }
    if (a.noAvatar.enabled && !member.user.avatar) {
      const res = await punish(member, a.noAvatar.action, 'no avatar');
      await alert(g, 'Default-avatar account blocked', [{ name: 'User', value: `${member.user.tag} (\`${member.id}\`)`, inline: true }, { name: 'Result', value: res, inline: true }], a.alertChannelId);
      return res === 'kicked' || res === 'banned';
    }
  } catch (err) { logger.error('[AntiRaid] error', err); }
  return false;
}
module.exports = { handleJoin };
