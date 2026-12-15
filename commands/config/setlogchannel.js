'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const Guild = require('../../models/Guild');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;
module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder().setName('setlogchannel').setDescription(`Set the mod-log channel`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addChannelOption(o => o.setName('channel').setDescription('Log channel').setRequired(true)),
  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { $set: { logChannelId: channel.id } }, { upsert: true });
    await interaction.reply({ embeds: [Embed.success('Log Channel Set', `${E.log} Log channel: <#${channel.id}>`)], flags: MessageFlags.Ephemeral });
  },
  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    const channel = message.mentions.channels.first();
    if (!channel) return message.reply({ embeds: [Embed.error('Missing', 'Mention a channel.')] });
    await Guild.findOneAndUpdate({ guildId: message.guildId }, { $set: { logChannelId: channel.id } }, { upsert: true });
    await message.reply({ embeds: [Embed.success('Log Channel Set', `${E.log} Log channel: <#${channel.id}>`)] });
  },
};
