'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const cfg    = require('../config/config');
const E      = cfg.EMOJIS;
const { getConfig } = require('../utils/guildConfig');
const { fill } = require('../utils/template');
module.exports = {
  name: 'guildMemberRemove',
  async execute(client, member) {
    const roles = member.roles.cache.filter(r => r.id !== member.guild.id).map(r => `<@&${r.id}>`).join(', ') || 'None';
    const embed = Embed.log('Member Left', E.leave, [
      { name: `${E.leave} User`,  value: `\`${member.user.tag}\``,    inline: true },
      { name: `${E.info} ID`,     value: `\`${member.id}\``,          inline: true },
      { name: `${E.role} Roles`,  value: roles.slice(0, 1024),        inline: false },
      { name: `${E.sparkle} Member Count`, value: `**${member.guild.memberCount}**`, inline: true },
    ]);
    embed.setThumbnail(member.user.displayAvatarURL({ dynamic: true }));
    await modLog.sendLog(member.guild, embed, 'memberLeave');

    // ── Goodbye message ──────────────────────────────────────────────────
    try {
      const conf = await getConfig(member.guild.id);
      const w = conf.welcome;
      if (conf.modules.welcome && w.leaveEnabled && w.leaveChannelId) {
        const ch = member.guild.channels.cache.get(w.leaveChannelId);
        if (ch?.isTextBased() && ch.permissionsFor(member.guild.members.me)?.has(['SendMessages']))
          await ch.send(require('../utils/messageBuilder').buildMessage(
            { embed: w.leaveEmbed, color: w.leaveColor, title: w.leaveTitle, imageUrl: w.leaveImageUrl },
            fill(w.leaveMessage, member), t => fill(t, member)));
      }
    } catch (_) {}
  },
};
