// commands/xp/rank.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { levelFromXp } = require('../../utils/xpUtils');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['level', 'lvl'],

  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription(`View your XP rank`)
    .addUserOption(o => o.setName('user').setDescription('User to check').setRequired(false)),

  async execute(interaction) {
    const target   = interaction.options.getMember('user') ?? interaction.member;
    const userData = await User.findOne({ userId: target.id, guildId: interaction.guildId }).lean();
    if (!userData?.xp)
      return interaction.reply({ embeds: [Embed.info('No Data', `${E.info}  ${target.user.username} hasn't earned any XP yet.`)] });

    const { level, levelXp, nextXp } = levelFromXp(userData.xp);
    const rank = await User.countDocuments({ guildId: interaction.guildId, xp: { $gt: userData.xp } }) + 1;
    await interaction.reply({
      embeds: [Embed.rank(target, { xp: userData.xp, level, messageCount: userData.messageCount ?? 0 }, rank, levelXp, nextXp)],
    });
  },

  async executePrefix(message, args) {
    const target   = message.mentions.members.first() ?? message.member;
    const userData = await User.findOne({ userId: target.id, guildId: message.guildId }).lean();
    if (!userData?.xp)
      return message.reply({ embeds: [Embed.info('No Data', `${E.info}  ${target.user.username} has no XP yet.`)] });
    const { level, levelXp, nextXp } = levelFromXp(userData.xp);
    const rank = await User.countDocuments({ guildId: message.guildId, xp: { $gt: userData.xp } }) + 1;
    await message.reply({
      embeds: [Embed.rank(target, { xp: userData.xp, level, messageCount: userData.messageCount ?? 0 }, rank, levelXp, nextXp)],
    });
  },
};
