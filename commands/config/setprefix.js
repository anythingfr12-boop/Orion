'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const Guild = require('../../models/Guild');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setprefix')
    .setDescription(`Set the bot prefix for this server`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addStringOption(o => o.setName('prefix').setDescription('New prefix (1–5 chars)').setRequired(true).setMinLength(1).setMaxLength(5)),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });
    }

    const prefix = interaction.options.getString('prefix');
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { $set: { prefix } }, { upsert: true });

    // Invalidate prefix cache immediately
    try {
      const { invalidatePrefix } = require('../../events/messageCreate');
      invalidatePrefix(interaction.guildId);
    } catch (_) {}

    await interaction.reply({
      embeds: [Embed.success('Prefix Updated!',
        `${E.config}  The bot prefix has been changed to \`${prefix}\`.\n\n` +
        `${E.info}  You can now use \`${prefix}help\` to see all commands.\n` +
        `${E.sparkle}  Slash commands (\`/command\`) always work regardless of prefix.`)],
      flags: MessageFlags.Ephemeral,
    });
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });
    }

    const prefix = args[0];
    if (!prefix) {
      return message.reply({
        embeds: [Embed.missingArgs('setprefix', '!setprefix <prefix>', 'You must provide a new prefix.')],
      });
    }
    if (prefix.length > 5) {
      return message.reply({
        embeds: [Embed.invalidArg('prefix', 'Must be 1–5 characters.', prefix)],
      });
    }

    await Guild.findOneAndUpdate({ guildId: message.guildId }, { $set: { prefix } }, { upsert: true });

    // Invalidate prefix cache immediately
    try {
      const { invalidatePrefix } = require('../../events/messageCreate');
      invalidatePrefix(message.guildId);
    } catch (_) {}

    await message.reply({
      embeds: [Embed.success('Prefix Updated!',
        `${E.config}  Prefix changed to \`${prefix}\`.\n\n` +
        `${E.info}  Use \`${prefix}help\` to see all commands.`)],
    });
  },
};
