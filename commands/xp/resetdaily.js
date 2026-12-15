// commands/xp/resetdaily.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { runDailyReset } = require('../../schedulers/reset');
const { isModOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('resetdaily')
    .setDescription(`Manually reset all daily XP now`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')], flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await runDailyReset();
    await interaction.editReply({ embeds: [Embed.success('Daily Reset', `${E.fire} All daily XP has been reset.`)] });
  },

  async executePrefix(message) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    await runDailyReset();
    await message.reply({ embeds: [Embed.success('Daily Reset', `${E.fire} Daily XP reset.`)] });
  },
};
