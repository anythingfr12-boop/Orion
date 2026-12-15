// commands/moderation/unhide.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unhide')
    .setDescription(`Make a hidden channel visible again`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unhide (default: current)').setRequired(false))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'unhide');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });

    const channel = interaction.options.getChannel('channel') ?? interaction.channel;
    const reason  = interaction.options.getString('reason')   ?? 'No reason provided';

    await channel.permissionOverwrites.edit(
      interaction.guild.roles.everyone,
      { ViewChannel: null },
      { reason: `${interaction.user.tag}: ${reason}` },
    );

    await interaction.reply({
      embeds: [Embed.success('Channel Visible',
        `${E.unhide}  <#${channel.id}> is now visible to @everyone.\n${E.info}  ${reason}`)],
    });

    await modLog.sendLog(interaction.guild, Embed.log('Channel Unhidden', E.unhide, [
      { name: `${E.unhide}  Channel`, value: `<#${channel.id}>`,         inline: true },
      { name: `${E.shield}  By`,      value: `<@${interaction.user.id}>`, inline: true },
      { name: `${E.info}  Reason`,    value: reason,                      inline: false },
    ]));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'unhide');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const channel = message.mentions.channels.first() ?? message.channel;
    const reason  = args.slice(1).join(' ') || 'No reason';
    await channel.permissionOverwrites.edit(message.guild.roles.everyone, { ViewChannel: null });
    await message.reply({ embeds: [Embed.success('Channel Visible', `${E.unhide}  <#${channel.id}> is now visible.`)] });
    await modLog.sendLog(message.guild, Embed.log('Channel Unhidden', E.unhide, [
      { name: 'Channel', value: `<#${channel.id}>`, inline: true },
      { name: 'By', value: `<@${message.author.id}>`, inline: true },
    ]));
  },
};
