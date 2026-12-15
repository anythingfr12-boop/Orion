'use strict';
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionsBitField } = require('discord.js');
const Guild  = require('../models/Guild');
const links  = require('../utils/links');
const logger = require('../utils/logger');
const cfg    = require('../config/config');
const E = cfg.EMOJIS;

module.exports = {
  name: 'guildCreate',
  async execute(client, guild) {
    logger.info(`[Guild] Joined ${guild.name} (${guild.id}) — ${guild.memberCount} members | total ${client.guilds.cache.size}`);
    await Guild.updateOne({ guildId: guild.id }, { $set: { leftAt: null } }).catch(() => {});   // re-added within 30 days → keep old settings

    // Friendly first message in the system channel (or the first channel we can speak in)
    const me = guild.members.me;
    const ch = [guild.systemChannel, ...guild.channels.cache.filter(c => c.type === ChannelType.GuildText).values()]
      .find(c => c && c.permissionsFor(me)?.has([PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.EmbedLinks]));
    if (!ch) return;

    const dash = links.dashboardUrl(), support = links.supportUrl();
    const embed = new EmbedBuilder().setColor(cfg.COLORS.DEFAULT).setTitle(`${E.sparkle}  Thanks for adding ${cfg.BOT_NAME}!`)
      .setDescription([
        `${E.mod} **Moderation** with role hierarchy · ${E.giveaway} **Giveaways** · ${E.ticket} **Tickets** · ${E.config} **Automod, Anti-Raid, Logging, Welcome** and more.`,
        '',
        `**Get started**`,
        `• \`/help\` — browse every command`,
        dash ? `• \`/dashboard\` — configure everything on the web` : `• \`/help\` — see every command and category`,
        `• Move my role **above** the roles I should moderate`,
        `• \`/privacy\` — what data I store`,
      ].join('\n'));
    const row = new ActionRowBuilder();
    if (dash)    row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Dashboard').setEmoji(E.shield).setURL(dash));
    if (support) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Support').setEmoji(E.support).setURL(support));
    await ch.send({ embeds: [embed], components: row.components.length ? [row] : [] }).catch(() => {});
  },
};
