// commands/xp/removexp.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { levelFromXp } = require('../../utils/xpUtils');
const { isXpManagerOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['takexp', 'deductxp'],

  data: new SlashCommandBuilder()
    .setName('removexp')
    .setDescription(`Remove XP from a member`)
    .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount of XP to remove (1–100,000)').setRequired(true).setMinValue(1).setMaxValue(100_000)),

  async execute(interaction) {
    if (!await isXpManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    const amount = interaction.options.getInteger('amount');

    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'That member is not in this server.')], flags: MessageFlags.Ephemeral });
    if (target.user.bot) return interaction.reply({ embeds: [Embed.error('Invalid', "Bots have no XP.")], flags: MessageFlags.Ephemeral });

    const userData = await User.findOne({ userId: target.id, guildId: interaction.guildId });
    if (!userData?.xp)
      return interaction.reply({ embeds: [Embed.info('No XP', `${E.info}  ${target} has no XP to remove.`)], flags: MessageFlags.Ephemeral });

    const newXp = Math.max(0, userData.xp - amount);
    const { level: newLevel } = levelFromXp(newXp);
    await userData.updateOne({ $set: { xp: newXp, level: newLevel } });

    return interaction.reply({
      embeds: [Embed.success('XP Removed', `${E.xp}  Removed **${Math.min(amount, userData.xp).toLocaleString()} XP** from ${target}.\n${E.star}  New total: **${newXp.toLocaleString()} XP** (Level **${newLevel}**)`).setThumbnail(target.user.displayAvatarURL({ size: 64 }))],
    });
  },

  async executePrefix(message, args) {
    if (!await isXpManagerOrAdmin(message.member, message.guildId))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`removexp <@user> <amount>\``)] });
    if (target.user.bot) return message.reply({ embeds: [Embed.error('Invalid', "Bots have no XP.")] });

    const amount = parseInt(args[1] || args[0]);
    if (!amount || isNaN(amount) || amount < 1 || amount > 100_000)
      return message.reply({ embeds: [Embed.warn('Invalid Amount', `${E.warn}  Provide a valid XP amount (1–100,000).`)] });

    const userData = await User.findOne({ userId: target.id, guildId: message.guildId });
    if (!userData?.xp)
      return message.reply({ embeds: [Embed.info('No XP', `${E.info}  ${target} has no XP to remove.`)] });

    const newXp = Math.max(0, userData.xp - amount);
    const { level: newLevel } = levelFromXp(newXp);
    await userData.updateOne({ $set: { xp: newXp, level: newLevel } });

    return message.reply({
      embeds: [Embed.success('XP Removed', `${E.xp}  Removed **${Math.min(amount, userData.xp).toLocaleString()} XP** from ${target}.\n${E.star}  New total: **${newXp.toLocaleString()} XP** (Level **${newLevel}**)`)],
    });
  },
};
