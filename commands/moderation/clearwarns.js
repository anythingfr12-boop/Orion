// commands/moderation/clearwarns.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed   = require('../../utils/embedBuilder');
const modLog  = require('../../utils/modLog');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases:  ['clearwarnings', 'delwarn'],
  data: new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription(`Clear warnings for a member`)
    .addUserOption(o => o.setName('user').setDescription('Member to clear warnings for').setRequired(true))
    .addStringOption(o => o.setName('warning_id').setDescription('Specific warning ID to clear (omit to clear all)').setRequired(false)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'clearwarns');
    if (!isMod) return interaction.reply({ embeds: [Embed.noPermission('Moderate Members')], flags: MessageFlags.Ephemeral });

    const target    = interaction.options.getUser('user');
    const warningId = interaction.options.getString('warning_id');

    if (warningId) {
      const deleted = await Warning.findOneAndUpdate(
        { _id: warningId, guildId: interaction.guildId, userId: target.id, type: { $in: ['warn', null] } },
        { $set: { active: false } },
      );
      if (!deleted) {
        return interaction.reply({
          embeds: [Embed.error('Not Found', `${E.error}  No warning with ID \`${warningId}\` found for **${target.username}**.`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        embeds: [Embed.success('Warning Cleared',
          `${E.clearwarn}  Warning \`${warningId}\` has been cleared for **${target.username}**.`)],
      });
    }

    const result = await Warning.updateMany(
      { guildId: interaction.guildId, userId: target.id, active: true, type: { $in: ['warn', null] } },
      { $set: { active: false } },
    );

    if (!result.modifiedCount) {
      return interaction.reply({
        embeds: [Embed.info('No Warnings', `${E.info}  **${target.username}** has no active warnings to clear.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      embeds: [Embed.success('All Warnings Cleared',
        `${E.clearwarn}  **${result.modifiedCount}** warning(s) cleared for **${target.username}**.\n` +
        `${E.info}  Their record is now clean.`)],
    });

    await modLog.sendLog(interaction.guild, Embed.mod('Clear Warnings', target, interaction.user, `Cleared ${result.modifiedCount} warning(s)`,
      [{ name: `${E.clearwarn}  Count`, value: `**${result.modifiedCount}** warnings removed`, inline: true }]));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'clearwarns');
    if (!isMod) return message.reply({ embeds: [Embed.noPermission('Moderate Members')] });

    const target = message.mentions.users.first();
    if (!target) {
      return message.reply({
        embeds: [Embed.missingArgs('clearwarns', '!clearwarns <@user>', 'Mention the user whose warnings you want to clear.')],
      });
    }

    const result = await Warning.updateMany(
      { guildId: message.guildId, userId: target.id, active: true, type: { $in: ['warn', null] } },
      { $set: { active: false } },
    );

    if (!result.modifiedCount) {
      return message.reply({ embeds: [Embed.info('No Warnings', `**${target.username}** has no active warnings.`)] });
    }

    await message.reply({
      embeds: [Embed.success('All Warnings Cleared',
        `${E.clearwarn}  **${result.modifiedCount}** warning(s) cleared for **${target.username}**.`)],
    });

    await modLog.sendLog(message.guild, Embed.mod('Clear Warnings', target, message.author, `Cleared ${result.modifiedCount} warning(s)`));
  },
};
