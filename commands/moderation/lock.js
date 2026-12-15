'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;
module.exports = {
  data: new SlashCommandBuilder().setName('lock').setDescription(`Lock a channel`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to lock').setRequired(false))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
  async execute(interaction) {
    const isMod = await can(interaction.member, 'lock');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission','You need the mod role.')], flags: MessageFlags.Ephemeral });
    const channel = interaction.options.getChannel('channel') ?? interaction.channel;
    const reason  = interaction.options.getString('reason') ?? 'No reason provided';
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
    await interaction.reply({ embeds: [Embed.success('Locked', `${E.lock} <#${channel.id}> is now locked.\n${E.info} ${reason}`)] });
    await modLog.sendLog(interaction.guild, Embed.log('Channel Locked', E.lock, [
      { name: `${E.lock} Channel`, value: `<#${channel.id}>`, inline: true },
      { name: `${E.shield} By`, value: `<@${interaction.user.id}>`, inline: true },
      { name: `${E.info} Reason`, value: reason, inline: false },
    ]));
  },
  async executePrefix(message, args) {
    const isMod = await can(message.member, 'lock');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission','')] });
    const channel = message.mentions.channels.first() ?? message.channel;
    const reason  = args.slice(1).join(' ') || 'No reason';
    await channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false });
    await message.reply({ embeds: [Embed.success('Locked', `${E.lock} <#${channel.id}> locked.\n${E.info} ${reason}`)] });
    await modLog.sendLog(message.guild, Embed.log('Channel Locked', E.lock, [{ name: 'Channel', value: `<#${channel.id}>`, inline: true }]));
  },
};
