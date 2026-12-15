// commands/xp/resetalldailymsg.js
'use strict';
const { SlashCommandBuilder, MessageFlags, PermissionsBitField } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['reseteverydailymsg'],

  data: new SlashCommandBuilder()
    .setName('resetalldailymsg')
    .setDescription(`Reset daily message count for ALL members in the server`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  Administrator only.`)], flags: MessageFlags.Ephemeral });

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await User.updateMany({ guildId: interaction.guildId }, { $set: { dailyMessageCount: 0 } });
    return interaction.editReply({
      embeds: [Embed.success('Daily Message Counts Reset', `${E.fire}  Reset daily message counts for **${result.modifiedCount.toLocaleString()}** members.`)],
    });
  },

  async executePrefix(message) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  Administrator only.`)] });

    const result = await User.updateMany({ guildId: message.guildId }, { $set: { dailyMessageCount: 0 } });
    return message.reply({
      embeds: [Embed.success('Daily Message Counts Reset', `${E.fire}  Reset daily message counts for **${result.modifiedCount.toLocaleString()}** members.`)],
    });
  },
};
