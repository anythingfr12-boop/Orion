// commands/config/setxpchannel.js
// Admins can restrict XP earning to specific channels.
// If no channels are set, XP works everywhere.
'use strict';

const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const Guild = require('../../models/Guild');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,

  data: new SlashCommandBuilder()
    .setName('setxpchannel')
    .setDescription(`Manage which channels award XP`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addStringOption(o =>
      o.setName('action')
        .setDescription('What to do')
        .setRequired(true)
        .addChoices(
          { name: 'add    — Allow XP in a channel',      value: 'add'   },
          { name: 'remove — Stop XP in a channel',       value: 'remove'},
          { name: 'clear  — Allow XP everywhere again',  value: 'clear' },
          { name: 'list   — Show current XP channels',   value: 'list'  },
        ))
    .addChannelOption(o =>
      o.setName('channel')
        .setDescription('Channel to add or remove (required for add/remove)')
        .setRequired(false)),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });
    }

    const action  = interaction.options.getString('action');
    const channel = interaction.options.getChannel('channel');
    const guildId = interaction.guildId;

    // ── List ──────────────────────────────────────────────────────────────────
    if (action === 'list') {
      const g = await Guild.findOne({ guildId }, 'xpChannelIds').lean();
      const ids = g?.xpChannelIds ?? [];
      if (ids.length === 0) {
        return interaction.reply({
          embeds: [Embed.info('XP Channels',
            `${E.xp}  XP is currently awarded in **all channels**.\n\n` +
            `${E.info}  Use \`/setxpchannel add #channel\` to restrict it.`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        embeds: [Embed.info('XP Channels',
          `${E.xp}  XP is awarded **only** in these channels:\n\n` +
          ids.map(id => `${E.messages} <#${id}>`).join('\n') +
          `\n\n${E.info}  Use \`/setxpchannel clear\` to allow XP everywhere.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ── Clear ─────────────────────────────────────────────────────────────────
    if (action === 'clear') {
      await Guild.findOneAndUpdate({ guildId }, { $set: { xpChannelIds: [] } }, { upsert: true });

      // Bust cache
      try { require('../../events/messageCreate').invalidateXpChannels(guildId); } catch (_) {}

      return interaction.reply({
        embeds: [Embed.success('XP Channels Cleared',
          `${E.xp}  XP will now be awarded in **all channels**.\n\n` +
          `${E.info}  Use \`/setxpchannel add\` to restrict channels again.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ── Add / Remove (need a channel) ─────────────────────────────────────────
    if (!channel) {
      return interaction.reply({
        embeds: [Embed.missingArgs('setxpchannel', '/setxpchannel add #channel', 'You must specify a channel for add/remove.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'add') {
      const g = await Guild.findOneAndUpdate(
        { guildId },
        { $addToSet: { xpChannelIds: channel.id } },
        { upsert: true, new: true },
      );

      try { require('../../events/messageCreate').invalidateXpChannels(guildId); } catch (_) {}

      const ids = g.xpChannelIds ?? [];
      return interaction.reply({
        embeds: [Embed.success('XP Channel Added',
          `${E.xp}  <#${channel.id}> will now award XP.\n\n` +
          `${E.info}  Active XP channels (${ids.length}):\n` +
          ids.map(id => `${E.messages} <#${id}>`).join('\n'))],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'remove') {
      const g = await Guild.findOneAndUpdate(
        { guildId },
        { $pull: { xpChannelIds: channel.id } },
        { upsert: true, new: true },
      );

      try { require('../../events/messageCreate').invalidateXpChannels(guildId); } catch (_) {}

      const ids = g.xpChannelIds ?? [];
      return interaction.reply({
        embeds: [Embed.success('XP Channel Removed',
          `${E.xp}  <#${channel.id}> will no longer award XP.\n\n` +
          `${E.info}  Remaining XP channels (${ids.length}):\n` +
          (ids.length ? ids.map(id => `${E.messages} <#${id}>`).join('\n') : '`None — XP works everywhere`'))],
        flags: MessageFlags.Ephemeral,
      });
    }
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });
    }
    return message.reply({
      embeds: [Embed.info('Use Slash Command',
        `${E.info}  Please use \`/setxpchannel\` for full channel management options.`)],
    });
  },
};
