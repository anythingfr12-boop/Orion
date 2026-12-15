'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;
module.exports = {
  cooldown: 5_000,
  aliases: ['pong', 'latency'],
  data: new SlashCommandBuilder().setName('ping').setDescription(`Check bot latency`),
  async execute(interaction) {
    const sent = await interaction.reply({ embeds: [Embed.info('Pinging…', `${E.loading} Measuring latency…`)], fetchReply: true });
    const rt   = sent.createdTimestamp - interaction.createdTimestamp;
    await interaction.editReply({ embeds: [Embed.success('Pong!', `${E.ping} All systems go!`, [
      { name: `${E.fire} Roundtrip`, value: `**${rt}ms**`, inline: true },
      { name: `${E.sparkle} WS Ping`, value: `**${Math.round(interaction.client.ws.ping)}ms**`, inline: true },
    ])] });
  },
  async executePrefix(message) {
    const start = Date.now();
    const sent  = await message.reply({ embeds: [Embed.info('Pinging…', `${E.loading}`)] });
    const ms    = Date.now() - start;
    await sent.edit({ embeds: [Embed.success('Pong!', `${E.ping} Results:`, [
      { name: `${E.fire} Response`, value: `**${ms}ms**`, inline: true },
      { name: `${E.sparkle} WS Ping`, value: `**${Math.round(message.client.ws.ping)}ms**`, inline: true },
    ])] });
  },
};
