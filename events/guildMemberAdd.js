'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const { getConfig } = require('../utils/guildConfig');
const { fill } = require('../utils/template');
const { buildMessage } = require('../utils/messageBuilder');
const PendingRole = require('../models/PendingRole');
const logger = require('../utils/logger');
const cfg    = require('../config/config');
const E      = cfg.EMOJIS;

module.exports = {
  name: 'guildMemberAdd',
  async execute(client, member) {
    // ── Anti-raid (may remove the member) ─────────────────────────────────
    const removed = await require('../modules/antiraid').handleJoin(member);

    // ── Join log ─────────────────────────────────────────────────────────
    const embed = Embed.log('Member Joined', E.join, [
      { name: `${E.join} User`,    value: `<@${member.id}>\n\`${member.user.tag}\``, inline: true },
      { name: `${E.info} ID`,      value: `\`${member.id}\``,                        inline: true },
      { name: `${E.clock} Account Created`, value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: `${E.sparkle} Member Count`,  value: `**${member.guild.memberCount}**`, inline: true },
    ]);
    embed.setThumbnail(member.user.displayAvatarURL({ dynamic: true }));
    await modLog.sendLog(member.guild, embed, 'memberJoin');

    if (removed) return;
    const conf = await getConfig(member.guild.id);

    // ── Autoroles ────────────────────────────────────────────────────────
    if (conf.modules.autoroles) {
      try {
        const ids = member.user.bot ? conf.autoroles.botRoleIds.map(roleId => ({ roleId, delayMinutes: 0 })) : conf.autoroles.roles;
        for (const r of ids) {
          if (!r.delayMinutes) {
            const role = member.guild.roles.cache.get(r.roleId);
            if (role && role.position < member.guild.members.me.roles.highest.position)
              await member.roles.add(role, 'Autorole').catch(() => {});
          } else {
            await PendingRole.create({ guildId: member.guild.id, userId: member.id, roleId: r.roleId, runAt: new Date(Date.now() + r.delayMinutes * 60_000) });
          }
        }
      } catch (err) { logger.error('[Autoroles] failed', err); }
    }

    // ── Welcome ──────────────────────────────────────────────────────────
    if (conf.modules.welcome) {
      const w = conf.welcome, f = t => fill(t, member);
      try {
        if (w.joinEnabled && w.joinChannelId) {
          const ch = member.guild.channels.cache.get(w.joinChannelId);
          if (ch?.isTextBased() && ch.permissionsFor(member.guild.members.me)?.has(['SendMessages'])) {
            const payload = buildMessage(
              { embed: w.joinEmbed, color: w.joinColor, title: w.joinTitle, imageUrl: w.joinImageUrl, thumbnailUrl: w.joinThumbnailUrl, footer: w.joinFooter },
              f(w.joinMessage), f,
              { mentionUserId: member.id, fallbackThumbnail: w.joinShowAvatar ? member.user.displayAvatarURL({ size: 256 }) : null });
            if (w.joinEmbed) payload.content = `<@${member.id}>`;          // ping the new member above the embed
            await ch.send(payload);
          }
        }
        if (w.dmEnabled && !member.user.bot)
          await member.send(buildMessage({ embed: w.dmEmbed, color: w.dmColor, title: w.dmTitle, imageUrl: w.dmImageUrl }, f(w.dmMessage), f)).catch(() => {});
      } catch (err) { logger.error('[Welcome] join failed', err); }
    }
  },
};
