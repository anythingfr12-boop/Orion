// commands/utility/editsnipe.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases: ['es', 'esnipe'],

  data: new SlashCommandBuilder()
    .setName('editsnipe')
    .setDescription(`Show the last edited message in this channel (before the edit)`),

  async execute(interaction) {
    await _show(interaction, interaction.channelId, interaction.client, false);
  },

  async executePrefix(message) {
    await _show(message, message.channelId, message.client, true);
  },
};

async function _show(ctx, channelId, client, isPrefix) {
  const cache = client.editSnipeCache;
  const entry = cache?.get(channelId);

  if (!entry) {
    const embed = Embed.info('Nothing to Edit-Snipe', `${E.info}  No recently edited messages found in this channel.\n${E.clock}  Edit-snipe cache expires after **10 minutes**.`);
    return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  const secAgo = Math.floor((Date.now() - entry.editedAt) / 1000);

  const embed = Embed.raw(cfg.COLORS.LOG)
    .setTitle(`${E.edit}  Edit-Sniped Message  —  <#${channelId}>`)
    .setAuthor({
      name: entry.authorTag,
      iconURL: entry.authorAvatar ?? undefined,
    })
    .addFields(
      { name: `${E.warn}  Before Edit`,  value: (entry.before?.slice(0, 1024)) || '*[empty]*', inline: false },
      { name: `${E.success}  After Edit`, value: (entry.after?.slice(0, 1024))  || '*[empty]*', inline: false },
      { name: `${E.user}  Author`,       value: `<@${entry.authorId}>`,  inline: true },
      { name: `${E.clock}  Edited`,      value: `**${secAgo}s** ago`,    inline: true },
      { name: `${E.link}  Jump`,         value: `[View Message](${entry.messageUrl})`, inline: true },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Edit-snipe cache clears after 10 min` })
    .setTimestamp(entry.editedAt);

  return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed] });
}
