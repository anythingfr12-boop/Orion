// commands/giveaway/glist.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const Giveaway = require('../../models/Giveaway');
const { uniqueCount } = require('../../utils/giveawayHelper');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('glist')
    .setDescription('List all active giveaways'),
  aliases: ['giveaways', 'gactive'],

  async execute(interaction) {
    const active = await Giveaway.find({ guildId: interaction.guildId, ended: false }).lean();
    if (!active.length) return interaction.reply({ embeds: [Embed.info('No Active Giveaways', `${E.info}  No giveaways running right now.`)] });

    const fields = active.map(g => ({
      name:  `${g.paused ? E.paused : E.giveaway}  ${g.prize}${g.paused ? ' (PAUSED)' : ''}`,
      value: `${E.trophy}  **${g.winners}** winner(s)  •  ${E.members}  **${uniqueCount(g.entries)}** participants  •  ${E.sparkle}  **${g.entries.length}** entries\n` +
             `${E.clock}  Ends <t:${g.endsAt}:R>  •  ${E.channel}  <#${g.channelId}>\n` +
             `${E.msg_id} Message ID: \`${g.messageId}\``,
      inline: false,
    }));

    await interaction.reply({ embeds: [Embed.info(`Active Giveaways (${active.length})`, `${E.giveaway}  Currently running giveaways:`, fields)] });
  },

  async executePrefix(message) {
    const active = await Giveaway.find({ guildId: message.guildId, ended: false }).lean();
    if (!active.length) return message.reply({ embeds: [Embed.info('No Active Giveaways', '')] });
    const fields = active.map(g => ({
      name:  `${g.paused ? E.paused : E.giveaway}  ${g.prize}`,
      value: `${E.trophy}  **${g.winners}** winner(s)  •  ${E.members}  **${uniqueCount(g.entries)}** participants  •  ${E.sparkle}  **${g.entries.length}** entries\n${E.clock}  Ends <t:${g.endsAt}:R>  •  \`${g.messageId}\``,
      inline: false,
    }));
    await message.reply({ embeds: [Embed.info(`Active Giveaways (${active.length})`, '', fields)] });
  },
};
