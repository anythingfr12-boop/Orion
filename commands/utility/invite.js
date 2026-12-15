'use strict';
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const links = require('../../utils/links');
const cfg = require('../../config/config');
const E = cfg.EMOJIS;

function build() {
  const rows = [], row = new ActionRowBuilder();
  const add = (url, label, emoji) => url && row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setEmoji(emoji).setURL(url));
  add(links.inviteUrl(), 'Invite me', E.invite); add(links.supportUrl(), 'Support server', E.support);
  add(links.dashboardUrl(), 'Dashboard', E.shield); add(links.privacyUrl(), 'Privacy', E.lock); add(links.termsUrl(), 'Terms', E.terms);
  if (row.components.length) rows.push(row);
  const embed = new EmbedBuilder().setColor(cfg.COLORS.DEFAULT).setTitle(`${E.invite}  Add ${cfg.BOT_NAME} to your server`)
    .setDescription(links.inviteUrl()
      ? 'Moderation with role hierarchy, giveaways, tickets, automod, anti-raid, logging, welcome messages and a full web dashboard.\n\nThe invite asks only for the permissions the features need — not Administrator.'
      : 'The invite link is not configured (CLIENT_ID is missing).');
  return { embeds: [embed], components: rows };
}
module.exports = {
  cooldown: 5_000, aliases: ['add', 'support'],
  data: new SlashCommandBuilder().setName('invite').setDescription('Get the bot invite, support server and dashboard links'),
  async execute(interaction) { return interaction.reply(build()); },
  async executePrefix(message) { return message.reply(build()); },
};
