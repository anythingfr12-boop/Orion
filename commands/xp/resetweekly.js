// commands/xp/resetweekly.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { runWeeklyReset } = require('../../schedulers/reset');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('resetweekly')
    .setDescription(`Manually reset all weekly XP now`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')], flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await runWeeklyReset();
    await interaction.editReply({ embeds: [Embed.success('Weekly Reset', `${E.sparkle} All weekly XP has been reset.`)] });
  },

  async executePrefix(message) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    await runWeeklyReset();
    await message.reply({ embeds: [Embed.success('Weekly Reset', `${E.sparkle} Weekly XP reset.`)] });
  },
};
