// commands/moderation/warn.js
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
  aliases:  ['w'],
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription(`Warn a member`)
    .addUserOption(o => o.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'warn');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    if (!target || target.user.bot) return interaction.reply({ embeds: [Embed.error('Invalid', 'Cannot warn bots.')], flags: MessageFlags.Ephemeral });
    if (target.id === interaction.user.id) return interaction.reply({ embeds: [Embed.error('Invalid', 'You cannot warn yourself.')], flags: MessageFlags.Ephemeral });

    await Warning.create({ guildId: interaction.guildId, userId: target.id, moderatorId: interaction.user.id, reason });
    const count = await Warning.countDocuments({ guildId: interaction.guildId, userId: target.id, active: true, type: { $in: ['warn', null] } });

    await sendModDM(target, { embeds: [Embed.dmNotice('Warning', interaction.guild.name, interaction.user.tag, reason, E.warn_mod)] }).catch(() => {});
    await interaction.reply({ embeds: [Embed.warn('Member Warned',
      `${E.warn_mod} **${target.user.tag}** has been warned.\n${E.info} Reason: ${reason}\n${E.star} Total warnings: **${count}**`)] });
    await modLog.sendLog(interaction.guild, Embed.mod('Warn', target.user, interaction.user, reason,
      [{ name: `${E.warn} Total Warnings`, value: `**${count}**`, inline: true }]));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'warn');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const target = message.mentions.members.first() || (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    const reason = args.slice(1).join(' ') || 'No reason provided';
    if (!target || target.user.bot) return message.reply({ embeds: [Embed.error('Invalid', 'Mention a valid member.')] });
    await Warning.create({ guildId: message.guildId, userId: target.id, moderatorId: message.author.id, reason });
    const count = await Warning.countDocuments({ guildId: message.guildId, userId: target.id, active: true, type: { $in: ['warn', null] } });
    await sendModDM(target, { embeds: [Embed.dmNotice('Warning', message.guild.name, message.author.tag, reason, E.warn_mod)] }).catch(() => {});
    await message.reply({ embeds: [Embed.warn('Member Warned', `${E.warn_mod} **${target.user.tag}** warned. Total: **${count}**\n${E.info} ${reason}`)] });
    await modLog.sendLog(message.guild, Embed.mod('Warn', target.user, message.author, reason, [{ name: `${E.warn} Total`, value: `**${count}**`, inline: true }]));
  },
};
