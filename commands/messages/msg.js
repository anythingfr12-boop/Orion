// commands/messages/msg.js  —  Show someone's counted minimum 3-word messages
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { getCount, getDailyCount, getRank } = require('../../utils/msgCounter');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

async function build(guildId, userId) {
  const [count, today] = await Promise.all([getCount(guildId, userId), getDailyCount(guildId, userId)]);
  const rank = await getRank(guildId, count);
  return Embed.info('Message Count', `${E.messages}  <@${userId}> has **${count.toLocaleString()}** counted message${count === 1 ? '' : 's'}.`, [
    { name: `${E.calendar}  Today (resets 12 AM IST)`, value: today.toLocaleString(), inline: true },
    { name: `${E.trophy}  Rank`, value: rank ? `#${rank}` : '—', inline: true },
  ]);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('msg')
    .setDescription('Show your (or someone\'s) counted messages')
    .addUserOption(o => o.setName('user').setDescription('Member (default: you)')),
  aliases: ['msgcount'],

  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    await interaction.reply({ embeds: [await build(interaction.guildId, user.id)] });
  },

  async executePrefix(message, args) {
    const raw = args[0]?.replace(/\D/g, '');
    const id  = message.mentions.users.first()?.id ?? (raw && /^\d{17,20}$/.test(raw) ? raw : message.author.id);
    await message.reply({ embeds: [await build(message.guildId, id)] });
  },
};
