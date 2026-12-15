'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;
module.exports = {
  data: new SlashCommandBuilder().setName('unlock').setDescription(`Unlock a channel`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unlock').setRequired(false))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
  async execute(interaction) {
    const isMod = await can(interaction.member, 'unlock');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission','You need the mod role.')], flags: MessageFlags.Ephemeral });
    const channel = interaction.options.getChannel('channel') ?? interaction.channel;
    const reason  = interaction.options.getString('reason') ?? 'No reason provided';
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
    await interaction.reply({ embeds: [Embed.success('Unlocked', `${E.unlock} <#${channel.id}> is now unlocked.\n${E.info} ${reason}`)] });
    await modLog.sendLog(interaction.guild, Embed.log('Channel Unlocked', E.unlock, [
      { name: `${E.unlock} Channel`, value: `<#${channel.id}>`, inline: true },
      { name: `${E.shield} By`, value: `<@${interaction.user.id}>`, inline: true },
    ]));
  },
  async executePrefix(message, args) {
    const isMod = await can(message.member, 'unlock');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission','')] });
    const channel = message.mentions.channels.first() ?? message.channel;
    await channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: null });
    await message.reply({ embeds: [Embed.success('Unlocked', `${E.unlock} <#${channel.id}> unlocked.`)] });
  },
};
