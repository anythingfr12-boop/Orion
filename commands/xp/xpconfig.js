// commands/xp/xpconfig.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed      = require('../../utils/embedBuilder');
const GuildModel = require('../../models/Guild');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['levelconfig', 'xpsettings'],

  data: new SlashCommandBuilder()
    .setName('xpconfig')
    .setDescription(`View the current XP and level-up configuration for this server`),

  async execute(interaction) {
    await _show(interaction, interaction.guildId, false);
  },

  async executePrefix(message) {
    await _show(message, message.guildId, true);
  },
};

async function _show(ctx, guildId, isPrefix) {
  const guild = await GuildModel.findOne({ guildId }).lean();

  const xpChannels    = guild?.xpChannelIds?.length
    ? guild.xpChannelIds.map(id => `<#${id}>`).join(', ')
    : '**All channels**';

  const msgChannels   = guild?.msgCountChannelIds?.length
    ? guild.msgCountChannelIds.map(id => `<#${id}>`).join(', ')
    : '**All channels**';

  const levelChannel  = guild?.levelChannelId ? `<#${guild.levelChannelId}>` : '*(same channel as message)*';
  const modRole       = guild?.modRoleId       ? `<@&${guild.modRoleId}>`       : '*(not set)*';
  const xpManagerRole = guild?.xpManagerRoleId ? `<@&${guild.xpManagerRoleId}>` : '*(not set)*';
  const multipliers   = guild?.xpMultipliers?.length
    ? guild.xpMultipliers.map(m => `<@&${m.roleId}> → **${m.multiplier}x**`).join('\n')
    : '*(none set)*';
  const levelRoles    = guild?.levelRoles?.length
    ? guild.levelRoles.sort((a, b) => a.level - b.level).map(lr => `Level **${lr.level}** → <@&${lr.roleId}>`).join('\n')
    : '*(none set)*';

  const embed = Embed.raw(cfg.COLORS.XP)
    .setTitle(`${E.config}  XP Configuration  —  ${ctx.guild?.name ?? 'Server'}`)
    .addFields(
      { name: `${E.xp}  XP Per Message`,        value: `**${cfg.XP.MIN_PER_MSG}** – **${cfg.XP.MAX_PER_MSG}** XP`, inline: true },
      { name: `${E.clock}  XP Cooldown`,         value: `**${cfg.XP.MSG_COOLDOWN / 1000}s** per message`,             inline: true },
      { name: `${E.config}  Bot Reply Penalty`,  value: `**${cfg.XP.BOT_REPLY_MULT}x** multiplier`,                   inline: true },
      { name: `${E.channel}  XP Channels`,       value: xpChannels,                                                   inline: false },
      { name: `${E.messages}  Msg Count Channels`, value: msgChannels,                                                 inline: false },
      { name: `${E.levelup}  Level-Up Channel`,  value: levelChannel,                                                  inline: true },
      { name: `${E.shield}  Mod Role`,           value: modRole,                                                       inline: true },
      { name: `${E.xp}  XP Manager Role`,        value: xpManagerRole,                                                 inline: true },
      { name: `${E.sparkle}  XP Multipliers`,    value: multipliers,                                                   inline: false },
      { name: `${E.reward}  Level Roles`,         value: levelRoles,                                                   inline: false },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Use /setxpchannel, /setlevelrole etc. to configure` })
    .setTimestamp();

  return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}
