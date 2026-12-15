// commands/giveaway/gstats.js  —  Server giveaway statistics
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const Giveaway = require('../../models/Giveaway');
const cfg      = require('../../config/config');
const E        = cfg.EMOJIS;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('gstats')
    .setDescription('Show giveaway statistics for this server'),
  aliases: ['giveawaystats', 'gs'],

  async execute(interaction) {
    await interaction.deferReply();
    const stats = await Giveaway.getStats(interaction.guildId);

    // Get most recent ended giveaway winners
    const recent = await Giveaway.find({ guildId: interaction.guildId, ended: true });
    const withWinners = recent.filter(g => g.winnerIds?.length > 0);
    const latest = withWinners[withWinners.length - 1];

    const winRate = stats.total > 0 ? ((stats.ended / stats.total) * 100).toFixed(0) : '0';
    const avgEntries = stats.ended > 0 ? Math.round(stats.totalEntries / Math.max(stats.ended, 1)) : 0;

    await interaction.editReply({
      embeds: [Embed.info(`${E.giveaway}  Giveaway Stats — ${interaction.guild.name}`, '\u200b', [
        { name: `${E.giveaway}  Total Giveaways`,   value: `**${stats.total}**`,        inline: true },
        { name: `${E.success}  Active Now`,          value: `**${stats.active}**`,       inline: true },
        { name: `${E.trophy}  Completed`,            value: `**${stats.ended}**`,        inline: true },
        { name: `${E.crown}  Total Winners`,         value: `**${stats.totalWinners}**`, inline: true },
        { name: `${E.sparkle}  Total Entries Ever`,  value: `**${stats.totalEntries}**`, inline: true },
        { name: `${E.number}  Avg Entries / Gwy`,    value: `**${avgEntries}**`,         inline: true },
        { name: `${E.fire}  Most Entries in 1 Gwy`,  value: `**${stats.maxEntries}**`,   inline: true },
        ...(latest ? [{
          name:   `${E.star}  Most Recent Winner(s)`,
          value:  latest.winnerIds.map(id => `<@${id}>`).join(', ') + `\n*Prize: ${latest.prize}*`,
          inline: false,
        }] : []),
      ])],
    });
  },

  async executePrefix(message) {
    const stats  = await Giveaway.getStats(message.guildId);
    const recent = await Giveaway.find({ guildId: message.guildId, ended: true });
    const withWinners = recent.filter(g => g.winnerIds?.length > 0);
    const latest = withWinners[withWinners.length - 1];
    const avgEntries = stats.ended > 0 ? Math.round(stats.totalEntries / Math.max(stats.ended, 1)) : 0;

    await message.reply({
      embeds: [Embed.info(`${E.giveaway}  Giveaway Stats`, '\u200b', [
        { name: `${E.giveaway}  Total`,             value: `**${stats.total}**`,        inline: true },
        { name: `${E.success}  Active`,             value: `**${stats.active}**`,       inline: true },
        { name: `${E.trophy}  Completed`,           value: `**${stats.ended}**`,        inline: true },
        { name: `${E.crown}  Total Winners`,        value: `**${stats.totalWinners}**`, inline: true },
        { name: `${E.sparkle}  Total Entries`,      value: `**${stats.totalEntries}**`, inline: true },
        { name: `${E.number}  Avg Entries / Gwy`,   value: `**${avgEntries}**`,         inline: true },
        ...(latest ? [{ name: `${E.star}  Recent Winner`, value: latest.winnerIds.map(id => `<@${id}>`).join(', ') + ` — *${latest.prize}*`, inline: false }] : []),
      ])],
    });
  },
};
