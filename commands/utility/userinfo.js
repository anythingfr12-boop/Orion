// commands/utility/userinfo.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases:  ['ui', 'whois'],
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription(`View detailed information about a user`)
    .addUserOption(o => o.setName('user').setDescription('User to look up').setRequired(false)),

  async execute(interaction) {
    const target = interaction.options.getMember('user') ?? interaction.member;
    const user   = target.user ?? await interaction.client.users.fetch(target.id, { force: true });
    await interaction.reply({ embeds: [Embed.userInfo(target, user)] });
  },

  async executePrefix(message, args) {
    const target = message.mentions.members.first() ??
      (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null) ??
      message.member;
    const user = await message.client.users.fetch(target.id, { force: true }).catch(() => target.user);
    await message.reply({ embeds: [Embed.userInfo(target, user)] });
  },
};
