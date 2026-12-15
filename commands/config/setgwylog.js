// commands/config/setgwylog.js
'use strict';
const { SlashCommandBuilder, ChannelType, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Guild = require('../../models/Guild');
const { isAdminOrHigher } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setgwylog')
    .setDescription('Set the giveaway log channel')
    .addChannelOption(o => o.setName('channel').setDescription('Log channel').setRequired(true).addChannelTypes(ChannelType.GuildText)),

  async execute(interaction) {
    if (!await isAdminOrHigher(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });
    const ch = interaction.options.getChannel('channel');
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { gwyLogChannelId: ch.id }, { upsert: true });
    await tempReply(interaction, { embeds: [Embed.success('Giveaway Log Set', `${E.gwy_log}  Giveaway logs will be sent to ${ch}.`)] });
  },

  async executePrefix(message, args) {
    if (!await isAdminOrHigher(message.member, message.guildId))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });
    const ch = message.mentions.channels.first();
    if (!ch) return message.reply({ embeds: [Embed.missingArgs('setgwylog', '!setgwylog #channel')] });
    await Guild.findOneAndUpdate({ guildId: message.guildId }, { gwyLogChannelId: ch.id }, { upsert: true });
    await tempReply(message, { embeds: [Embed.success('Giveaway Log Set', `${E.gwy_log}  Giveaway logs → ${ch}.`)] });
  },
};
