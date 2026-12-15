// /deletedata — wipe EVERYTHING stored about this server (server owner / Administrator only)
'use strict';
const { SlashCommandBuilder, PermissionsBitField, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } = require('discord.js');
const { purgeGuild } = require('../../utils/guildData');
const { invalidateConfig } = require('../../utils/guildConfig');
const { invalidatePermCache } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E = cfg.EMOJIS;

module.exports = {
  cooldown: 10_000,
  data: new SlashCommandBuilder().setName('deletedata').setDescription('Permanently delete ALL data stored about this server')
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator).setContexts(0),

  async execute(interaction, client) {
    client = client ?? interaction.client;
    const ok = interaction.user.id === interaction.guild.ownerId || interaction.memberPermissions.has(PermissionsBitField.Flags.Administrator);
    if (!ok) return interaction.reply({ content: 'Only the server owner or an Administrator can do this.', flags: MessageFlags.Ephemeral });

    const key = `confirm:deldata:${interaction.guildId}:${interaction.user.id}`;
    client.pendingConfirms ??= new Map();
    client.pendingConfirms.set(key, async (btn, confirmed) => {
      if (btn.user.id !== interaction.user.id) return btn.reply({ content: 'Only the person who ran the command can confirm.', flags: MessageFlags.Ephemeral });
      if (!confirmed) return btn.update({ content: 'Cancelled — nothing was deleted.', embeds: [], components: [] });
      const n = await purgeGuild(interaction.guildId);
      invalidateConfig(interaction.guildId); invalidatePermCache(interaction.guildId);
      return btn.update({ content: `${E.delete} Deleted **${n}** records. The bot is back to default settings for this server.`, embeds: [], components: [] });
    });
    setTimeout(() => client.pendingConfirms?.delete(key), 60_000).unref?.();

    return interaction.reply({
      flags: MessageFlags.Ephemeral,
      embeds: [new EmbedBuilder().setColor(cfg.COLORS.ERROR).setTitle(`${E.warn} Delete all server data?`)
        .setDescription('This permanently removes settings, warnings, giveaways, tickets, XP, message counts and logs for **this server**. It cannot be undone.')],
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`confirm:deldata:${interaction.guildId}:${interaction.user.id}`).setLabel('Yes, delete everything').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`cancel:deldata:${interaction.guildId}:${interaction.user.id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary))],
    });
  },
};
