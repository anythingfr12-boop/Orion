// commands/moderation/softban.js
// Soft-ban: ban then immediately unban to purge recent messages without keeping the ban.
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const { sendModDM } = require('../../utils/modDm');
const Embed   = require('../../utils/embedBuilder');
const modLog  = require('../../utils/modLog');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases: ['sban'],

  data: new SlashCommandBuilder()
    .setName('softban')
    .setDescription(`Softban a member — ban and immediately unban to purge their messages`)
    .addUserOption(o => o.setName('user').setDescription('Member to softban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true))
    .addIntegerOption(o => o.setName('days').setDescription('Days of messages to delete (1–7, default 7)').setMinValue(1).setMaxValue(7)),

  async execute(interaction) {
    if (!await can(interaction.member, 'softban'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    const days   = interaction.options.getInteger('days') ?? 7;

    if (!target)          return interaction.reply({ embeds: [Embed.error('Not Found', 'That user is not in this server.')], flags: MessageFlags.Ephemeral });
    if (!target.bannable) return interaction.reply({ embeds: [Embed.error('Cannot Ban', 'I cannot ban this user.')], flags: MessageFlags.Ephemeral });
    if (target.id === interaction.user.id) return interaction.reply({ embeds: [Embed.error('Invalid', 'You cannot softban yourself.')], flags: MessageFlags.Ephemeral });

    await interaction.deferReply();

    await Warning.create({ guildId: interaction.guildId, userId: target.id, moderatorId: interaction.user.id, reason, type: 'softban' });
    await sendModDM(target, { embeds: [Embed.dmNotice('Soft Ban (message purge)', interaction.guild.name, interaction.user.tag, reason, E.ban)] }).catch(() => {});
    await target.ban({ reason: `[SOFTBAN] ${interaction.user.tag}: ${reason}`, deleteMessageSeconds: days * 86_400 });
    await interaction.guild.bans.remove(target.id, `[SOFTBAN unban] ${reason}`);

    await interaction.editReply({
      embeds: [Embed.success('Member Soft Banned',
        `${E.success}  **${target.user.tag}** was soft-banned (messages from last **${days}d** deleted).\n` +
        `${E.info}  They are **not** permanently banned — they may rejoin.\n${E.warn}  Reason: ${reason}`,
      )],
    });

    await modLog.sendLog(interaction.guild, Embed.mod('Soft Ban', target.user, interaction.user, reason, [
      { name: `${E.delete}  Messages Purged`, value: `Last **${days}d**`, inline: true },
    ]));
  },

  async executePrefix(message, args) {
    if (!await can(message.member, 'softban'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    const reason = args.slice(1).join(' ') || 'No reason provided';

    if (!target)          return message.reply({ embeds: [Embed.error('Not Found', 'Mention a valid member.')] });
    if (!target.bannable) return message.reply({ embeds: [Embed.error('Cannot Ban', 'I cannot ban this user.')] });

    await Warning.create({ guildId: message.guildId, userId: target.id, moderatorId: message.author.id, reason, type: 'softban' });
    await sendModDM(target, { embeds: [Embed.dmNotice('Soft Ban', message.guild.name, message.author.tag, reason, E.ban)] }).catch(() => {});
    await target.ban({ reason: `[SOFTBAN] ${message.author.tag}: ${reason}`, deleteMessageSeconds: 7 * 86_400 });
    await message.guild.bans.remove(target.id, `[SOFTBAN unban] ${reason}`);

    await message.reply({
      embeds: [Embed.success('Member Soft Banned',
        `${E.success}  **${target.user.tag}** soft-banned (7d messages purged).\n${E.info}  They may rejoin.\n${E.warn}  ${reason}`,
      )],
    });
    await modLog.sendLog(message.guild, Embed.mod('Soft Ban', target.user, message.author, reason));
  },
};
