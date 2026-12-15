// commands/moderation/kick.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const { sendModDM } = require('../../utils/modDm');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases:  ['k'],
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription(`Kick a member from the server`)
    .addUserOption(o => o.setName('user').setDescription('Member to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'kick');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    if (!target?.kickable) return interaction.reply({ embeds: [Embed.error('Cannot Kick', 'I cannot kick that user. Check my role hierarchy.')], flags: MessageFlags.Ephemeral });
    if (target.id === interaction.user.id) return interaction.reply({ embeds: [Embed.error('Invalid', 'You cannot kick yourself.')], flags: MessageFlags.Ephemeral });
    await sendModDM(target, { embeds: [Embed.dmNotice('Kick', interaction.guild.name, interaction.user.tag, reason, E.kick)] }).catch(() => {});
    await target.kick(`${interaction.user.tag}: ${reason}`);
    await interaction.reply({ embeds: [Embed.success('Kicked', `${E.kick} **${target.user.tag}** has been kicked.\n${E.info} ${reason}`)] });
    await modLog.sendLog(interaction.guild, Embed.mod('Kick', target.user, interaction.user, reason));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'kick');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    const reason = args.slice(1).join(' ') || 'No reason provided';
    if (!target?.kickable) return message.reply({ embeds: [Embed.error('Cannot Kick', 'I cannot kick that user.')] });
    await sendModDM(target, { embeds: [Embed.dmNotice('Kick', message.guild.name, message.author.tag, reason, E.kick)] }).catch(() => {});
    await target.kick(`${message.author.tag}: ${reason}`);
    await message.reply({ embeds: [Embed.success('Kicked', `${E.kick} **${target.user.tag}** has been kicked.\n${E.info} ${reason}`)] });
    await modLog.sendLog(message.guild, Embed.mod('Kick', target.user, message.author, reason));
  },
};
