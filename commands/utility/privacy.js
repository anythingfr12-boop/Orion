'use strict';
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const links = require('../../utils/links');
const cfg = require('../../config/config');
const E = cfg.EMOJIS;

function build() {
  const embed = new EmbedBuilder().setColor(cfg.COLORS.INFO).setTitle(`${E.lock}  Privacy — what I store`)
    .setDescription([
      '**Stored per server:** your bot settings, warnings & mod notes, giveaway entries and results, ticket records, XP/level and message counts (numbers only), and dashboard activity logs.',
      '**Stored per user:** your Discord user ID together with the counts/records above.',
      '**Not stored:** message text. Messages are read in the moment for commands, automod and custom commands, then discarded. Deleted/edited messages for `/snipe` are kept in memory for a short time only.',
      '',
      '**Removal:** admins can wipe all data now with `/deletedata`. If the bot is removed from a server, its data is deleted automatically after **30 days**.',
      '**Sharing:** data is never sold. It is processed by Discord and the database host.',
    ].join('\n'));
  const row = new ActionRowBuilder();
  for (const [url, label] of [[links.privacyUrl(), 'Privacy Policy'], [links.termsUrl(), 'Terms of Service'], [links.supportUrl(), 'Support']])
    if (url) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url));
  return { embeds: [embed], components: row.components.length ? [row] : [] };
}
module.exports = {
  cooldown: 5_000, aliases: ['tos', 'terms'],
  data: new SlashCommandBuilder().setName('privacy').setDescription('See what data the bot stores and how to delete it'),
  async execute(interaction) { return interaction.reply(build()); },
  async executePrefix(message) { return message.reply(build()); },
};
