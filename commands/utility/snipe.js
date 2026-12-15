// commands/utility/snipe.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases: ['s'],

  data: new SlashCommandBuilder()
    .setName('snipe')
    .setDescription(`Show the last deleted message in this channel`),

  async execute(interaction) {
    await _show(interaction, interaction.channelId, interaction.client, false);
  },

  async executePrefix(message) {
    await _show(message, message.channelId, message.client, true);
  },
};

async function _show(ctx, channelId, client, isPrefix) {
  const cache = client.snipeCache;
  const entry = cache?.get(channelId);

  if (!entry) {
    const embed = Embed.info('Nothing to Snipe', `${E.info}  No recently deleted messages found in this channel.\n${E.clock}  Snipe cache expires after **10 minutes**.`);
    return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  const secAgo = Math.floor((Date.now() - entry.deletedAt) / 1000);

  const embed = Embed.raw(cfg.COLORS.MOD)
    .setTitle(`${E.delete}  Sniped Message  —  <#${channelId}>`)
    .setDescription(entry.content ? entry.content.slice(0, 4000) : '*[No text content — may have been an embed or attachment]*')
    .setAuthor({
      name: entry.authorTag,
      iconURL: entry.authorAvatar ?? undefined,
    })
    .addFields(
      { name: `${E.user}  Author`,     value: `<@${entry.authorId}>`, inline: true },
      { name: `${E.clock}  Deleted`,   value: `**${secAgo}s** ago (<t:${Math.floor(entry.deletedAt / 1000)}:R>)`, inline: true },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Snipe cache clears after 10 min` })
    .setTimestamp(entry.deletedAt);

  if (entry.attachments?.length) {
    const first = entry.attachments[0];
    const isImage = /\.(png|jpg|jpeg|gif|webp)$/i.test(first.name ?? '');
    if (isImage) embed.setImage(first.url);
    embed.addFields({ name: `${E.link}  Attachments`, value: entry.attachments.map(a => `[${a.name}](${a.url})`).join('\n'), inline: false });
  }

  return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed] });
}
