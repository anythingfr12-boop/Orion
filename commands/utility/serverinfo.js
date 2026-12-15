// commands/utility/serverinfo.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases:  ['si', 'guildinfo'],
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription(`View detailed information about this server`),

  async execute(interaction) {
    const guild = interaction.guild;
    await guild.members.fetch({ withPresences: false }).catch(() => {});
    const memberCount  = guild.memberCount;
    const onlineCount  = cfg.USE_PRESENCE ? guild.members.cache.filter(m => m.presence?.status === 'online').size : null;
    await interaction.reply({ embeds: [Embed.serverInfo(guild, memberCount, onlineCount)] });
  },

  async executePrefix(message) {
    const guild = message.guild;
    await guild.members.fetch({ withPresences: false }).catch(() => {});
    const memberCount  = guild.memberCount;
    const onlineCount  = cfg.USE_PRESENCE ? guild.members.cache.filter(m => m.presence?.status === 'online').size : null;
    await message.reply({ embeds: [Embed.serverInfo(guild, memberCount, onlineCount)] });
  },
};
