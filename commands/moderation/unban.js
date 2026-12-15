// commands/moderation/unban.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases:  ['ub'],
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription(`Unban a previously banned user`)
    .addStringOption(o => o.setName('user_id').setDescription('Discord User ID of the banned user').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for unban').setRequired(false)),

  async execute(interaction) {
    const isMod  = await can(interaction.member, 'unban');
    if (!isMod) return interaction.reply({ embeds: [Embed.noPermission('Ban Members')], flags: MessageFlags.Ephemeral });

    const userId = interaction.options.getString('user_id');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';

    if (!/^\d{17,20}$/.test(userId)) {
      return interaction.reply({
        embeds: [Embed.invalidArg('user_id', 'Must be a valid Discord User ID (17–20 digits).', userId)],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply();

    const bans = await interaction.guild.bans.fetch().catch(() => null);
    if (!bans) return interaction.editReply({ embeds: [Embed.error('Error', 'Could not fetch ban list.')] });

    const banned = bans.get(userId);
    if (!banned) {
      return interaction.editReply({
        embeds: [Embed.warn('Not Banned', `${E.warn}  User \`${userId}\` is not in the ban list.`)],
      });
    }

    await interaction.guild.bans.remove(userId, `${interaction.user.tag}: ${reason}`);

    await interaction.editReply({
      embeds: [Embed.success('User Unbanned',
        `${E.unban}  **${banned.user.tag}** has been unbanned.\n${E.info}  Reason: ${reason}`)],
    });

    await modLog.sendLog(interaction.guild, Embed.mod('Unban', banned.user, interaction.user, reason));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'unban');
    if (!isMod) return message.reply({ embeds: [Embed.noPermission('Ban Members')] });

    const userId = args[0];
    const reason = args.slice(1).join(' ') || 'No reason provided';

    if (!userId) {
      return message.reply({
        embeds: [Embed.missingArgs('unban', '!unban <user_id> [reason]', 'Provide the Discord user ID of the banned user.')],
      });
    }

    if (!/^\d{17,20}$/.test(userId)) {
      return message.reply({
        embeds: [Embed.invalidArg('user_id', 'Must be a valid Discord User ID (17–20 digits).', userId)],
      });
    }

    const bans = await message.guild.bans.fetch().catch(() => null);
    if (!bans) return message.reply({ embeds: [Embed.error('Error', 'Could not fetch ban list.')] });

    const banned = bans.get(userId);
    if (!banned) return message.reply({ embeds: [Embed.warn('Not Banned', `User \`${userId}\` is not banned.`)] });

    await message.guild.bans.remove(userId, `${message.author.tag}: ${reason}`);
    await message.reply({
      embeds: [Embed.success('Unbanned', `${E.unban}  **${banned.user.tag}** has been unbanned.\n${E.info}  ${reason}`)],
    });
    await modLog.sendLog(message.guild, Embed.mod('Unban', banned.user, message.author, reason));
  },
};
