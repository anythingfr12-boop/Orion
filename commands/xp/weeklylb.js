// commands/xp/weeklylb.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const User  = require('../../models/User');
const { levelFromXp } = require('../../utils/xpUtils');
const cfg   = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases:  ['wlb'],
  data: new SlashCommandBuilder()
    .setName('weeklylb')
    .setDescription(`View the weekly XP leaderboard`),

  async execute(interaction) {
    await interaction.deferReply();
    const users = await User.find({ guildId: interaction.guildId, weeklyXp: { $gt: 0 } })
      .sort({ weeklyXp: -1 }).limit(10).lean();
    if (!users.length)
      return interaction.editReply({ embeds: [Embed.info('No Data', 'No weekly XP recorded yet.')] });
    const entries = users.map(u => ({ userId: u.userId, xp: u.weeklyXp, level: levelFromXp(u.xp).level }));
    await interaction.editReply({ embeds: [Embed.leaderboard(interaction.guild.name, entries, 1, 1, 'Weekly', interaction.user.id)] });
  },

  async executePrefix(message) {
    const users = await User.find({ guildId: message.guildId, weeklyXp: { $gt: 0 } })
      .sort({ weeklyXp: -1 }).limit(10).lean();
    if (!users.length) return message.reply({ embeds: [Embed.info('No Data', 'No weekly XP yet.')] });
    const entries = users.map(u => ({ userId: u.userId, xp: u.weeklyXp, level: levelFromXp(u.xp).level }));
    await message.reply({ embeds: [Embed.leaderboard(message.guild.name, entries, 1, 1, 'Weekly', message.author.id)] });
  },
};
