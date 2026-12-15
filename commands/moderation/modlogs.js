// commands/moderation/modlogs.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed   = require('../../utils/embedBuilder');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

const TYPE_EMOJI = {
  warn:    E.warn_mod,
  note:    E.note,
  ban:     E.ban,
  kick:    E.kick,
  mute:    E.mute,
  tempban: E.clock,
  softban: E.softban,
};

const TYPE_LABEL = {
  warn:    'Warning',
  note:    'Note',
  ban:     'Ban',
  kick:    'Kick',
  mute:    'Mute',
  tempban: 'Temp Ban',
  softban: 'Soft Ban',
};

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases: ['infractions', 'cases', 'history', 'ml'],

  data: new SlashCommandBuilder()
    .setName('modlogs')
    .setDescription(`View the full moderation history of a member`)
    .addUserOption(o => o.setName('user').setDescription('Member to check').setRequired(true))
    .addStringOption(o => o.setName('type').setDescription('Filter by type').setRequired(false)
      .addChoices(
        { name: 'All', value: 'all' },
        { name: 'Warnings', value: 'warn' },
        { name: 'Notes', value: 'note' },
        { name: 'Bans', value: 'ban' },
        { name: 'Kicks', value: 'kick' },
        { name: 'Mutes', value: 'mute' },
        { name: 'Temp Bans', value: 'tempban' },
        { name: 'Soft Bans', value: 'softban' },
      )),

  async execute(interaction) {
    if (!await can(interaction.member, 'modlogs'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getUser('user');
    const filter = interaction.options.getString('type') ?? 'all';

    await _showLogs(interaction, target, filter, interaction.guildId, false);
  },

  async executePrefix(message, args) {
    if (!await can(message.member, 'modlogs'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const target = message.mentions.users.first() ?? (args[0] ? await message.client.users.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`modlogs <@user>\``)] });
    await _showLogs(message, target, 'all', message.guildId, true);
  },
};

async function _showLogs(ctx, targetUser, filter, guildId, isPrefix) {
  const query = { guildId, userId: targetUser.id };
  if (filter !== 'all') query.type = filter;

  const records = await Warning.find(query).sort({ createdAt: -1 }).limit(25).lean();

  if (!records.length) {
    const embed = Embed.info('No Moderation Logs', `${E.info}  No records found for <@${targetUser.id}>${filter !== 'all' ? ` (filter: \`${filter}\`)` : ''}.`);
    return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  const summary = {
    warn: 0, note: 0, ban: 0, kick: 0, mute: 0, tempban: 0, softban: 0,
  };
  for (const r of records) { if (summary[r.type ?? 'warn'] !== undefined) summary[r.type ?? 'warn']++; }

  const desc = records.map((r, i) => {
    const t     = r.type ?? 'warn';
    const emoji = TYPE_EMOJI[t] ?? E.unknown;
    const label = TYPE_LABEL[t] ?? t;
    const ts    = Math.floor(new Date(r.createdAt).getTime() / 1000);
    const exp   = r.expiresAt ? `\n  ${E.clock} Expires <t:${Math.floor(new Date(r.expiresAt).getTime() / 1000)}:R>` : '';
    const status = r.active ? '' : '  *(inactive)*';
    return `**${i + 1}.** ${emoji}  **${label}**${status}\n  ${E.info}  ${r.reason}\n  ${E.mod}  <@${r.moderatorId}> — <t:${ts}:d> <t:${ts}:t>${exp}`;
  }).join('\n\n');

  const summaryStr = Object.entries(summary).filter(([, v]) => v > 0)
    .map(([k, v]) => `${TYPE_EMOJI[k]}  **${v}** ${TYPE_LABEL[k]}${v !== 1 ? 's' : ''}`)
    .join('  •  ');

  const embed = Embed.raw(cfg.COLORS.MOD)
    .setTitle(`${E.mod}  Mod Logs  —  ${targetUser.username}`)
    .setThumbnail(targetUser.displayAvatarURL({ size: 64 }))
    .setDescription(`${summaryStr || 'No records'}\n\u200b\n${desc}`)
    .setFooter({ text: `${cfg.BOT_NAME}  •  ${records.length} record${records.length !== 1 ? 's' : ''} shown (newest first)` })
    .setTimestamp();

  return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}
