// commands/moderation/warnings.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed   = require('../../utils/embedBuilder');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  aliases: ['warns'],
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription(`View warnings for a member`)
    .addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'warnings');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });
    const target = interaction.options.getUser('user');
    const warns  = await Warning.find({ guildId: interaction.guildId, userId: target.id, active: true, type: { $in: ['warn', null] } }).sort({ createdAt: -1 }).limit(25).lean();
    if (!warns.length) return interaction.reply({ embeds: [Embed.success('Clean Record', `${E.success} **${target.username}** has no active warnings.`)] });
    const fields = warns.map((w, i) => ({
      name:  `${E.warn_mod}  Warning #${i + 1}  —  <t:${Math.floor(new Date(w.createdAt) / 1000)}:D>`,
      value: `${E.info} **Reason:** ${w.reason}\n${E.shield} **By:** <@${w.moderatorId}>`,
      inline: false,
    }));
    await interaction.reply({ embeds: [Embed.warn(`Warnings — ${target.username}`, `${E.warn} **${warns.length}** active warning(s) found.`, fields)] });
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'warnings');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const target = message.mentions.users.first();
    if (!target) return message.reply({ embeds: [Embed.error('Missing', 'Mention a user.')] });
    const warns = await Warning.find({ guildId: message.guildId, userId: target.id, active: true, type: { $in: ['warn', null] } }).sort({ createdAt: -1 }).limit(25).lean();
    if (!warns.length) return message.reply({ embeds: [Embed.success('Clean Record', `${E.success} **${target.username}** has no warnings.`)] });
    const fields = warns.map((w, i) => ({ name: `${E.warn_mod} #${i + 1}`, value: `${E.info} ${w.reason}\n${E.shield} <@${w.moderatorId}>`, inline: false }));
    await message.reply({ embeds: [Embed.warn(`Warnings — ${target.username}`, `**${warns.length}** warning(s).`, fields)] });
  },
};
