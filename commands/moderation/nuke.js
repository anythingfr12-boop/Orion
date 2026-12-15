// commands/moderation/nuke.js
// Nukes a channel: clones it with same permissions/topic then deletes the original.
'use strict';
const {
  SlashCommandBuilder, PermissionsBitField, ButtonBuilder, ButtonStyle,
  ActionRowBuilder, MessageFlags,
} = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: 15_000,
  aliases: ['cleanchannel', 'nuke'],

  data: new SlashCommandBuilder()
    .setName('nuke')
    .setDescription(`Nuke a channel — clone it then delete the original, wiping all messages`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to nuke (default: current channel)').setRequired(false)),

  async execute(interaction, client) {
    if (!await can(interaction.member, 'nuke'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const channel = interaction.options.getChannel('channel') ?? interaction.channel;
    return _confirm(interaction, channel, client, false);
  },

  async executePrefix(message, args, client) {
    if (!await can(message.member, 'nuke'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const channel = message.mentions.channels.first() ?? message.channel;
    return _confirm(message, channel, client, true);
  },
};

async function _confirm(ctx, channel, client, isPrefix) {
  const E = cfg.EMOJIS;
  const confirmId = `confirm:nuke:${channel.id}:${isPrefix ? ctx.id : ctx.id}`;
  const cancelId  = `cancel:nuke:${channel.id}:${isPrefix ? ctx.id : ctx.id}`;

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(confirmId).setLabel('Nuke It!').setStyle(ButtonStyle.Danger).setEmoji(E.nuke),
    new ButtonBuilder().setCustomId(cancelId).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
  );

  const payload = {
    embeds: [Embed.warn('Confirm Nuke',
      `${E.warn}  You are about to **NUKE** ${channel}.\n` +
      `${E.nuke}  This will delete **ALL messages** and recreate the channel.\n` +
      `${E.info}  Channel settings and permissions will be preserved.\n\n` +
      `**This action cannot be undone.**`,
    )],
    components: [row],
  };

  const msg = isPrefix
    ? await ctx.reply(payload)
    : await ctx.reply({ ...payload, flags: MessageFlags.Ephemeral });

  if (!client.pendingConfirms) client.pendingConfirms = new Map();

  client.pendingConfirms.set(confirmId, async (btnInt, confirmed) => {
    const invoker = isPrefix ? ctx.author.id : ctx.user.id;
    if (btnInt.user.id !== invoker)
      return btnInt.reply({ embeds: [Embed.error('Not Yours', 'Only the command invoker can confirm.')], flags: MessageFlags.Ephemeral });

    if (!confirmed) {
      return btnInt.update({ embeds: [Embed.info('Cancelled', 'Nuke was cancelled.')], components: [] });
    }

    try {
      // Clone the channel
      const newChannel = await channel.clone({
        reason: `Nuke by ${isPrefix ? ctx.author.tag : ctx.user.tag}`,
      });
      // Put the new channel in the same position
      await newChannel.setPosition(channel.position).catch(() => {});
      // Delete the old channel
      await channel.delete(`Nuke by ${isPrefix ? ctx.author.tag : ctx.user.tag}`);

      // Send nuke complete message in new channel
      const nukeEmbed = Embed.raw(cfg.COLORS.MOD)
        .setTitle(`${E.nuke}  Channel Nuked`)
        .setDescription(
          `${E.success}  This channel has been **nuked** and recreated.\n` +
          `${E.mod}  Moderator: <@${isPrefix ? ctx.author.id : ctx.user.id}>`,
        )
        .setTimestamp();

      await newChannel.send({ embeds: [nukeEmbed] });

      await modLog.sendLog(btnInt.guild, Embed.raw(cfg.COLORS.MOD)
        .setTitle(`${E.nuke}  Channel Nuked  —  #${newChannel.name}`)
        .addFields(
          { name: `${E.channel}  Channel`, value: `<#${newChannel.id}>`, inline: true },
          { name: `${E.mod}  Moderator`,   value: `<@${btnInt.user.id}>`, inline: true },
        ).setTimestamp()
      );
    } catch (err) {
      await btnInt.reply({ embeds: [Embed.error('Nuke Failed', `\`${err.message}\``)], flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  });

  setTimeout(() => {
    client.pendingConfirms?.delete(confirmId);
  }, 30_000);
}
