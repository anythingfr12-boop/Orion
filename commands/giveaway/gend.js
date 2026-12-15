// commands/giveaway/gend.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const Giveaway = require('../../models/Giveaway');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const { endGiveaway } = require('../../utils/giveawayHelper');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  aliases:  ['gforceend', 'gfe'],
  data: new SlashCommandBuilder()
    .setName('gend')
    .setDescription('Force-end an active giveaway')
    .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    const msgId = interaction.options.getString('message_id');
    const gwy   = await Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId, ended: false }).lean();
    if (!gwy) return interaction.reply({ embeds: [Embed.error('Not Found', 'No active giveaway with that message ID.')], flags: MessageFlags.Ephemeral });

    await interaction.reply({ embeds: [Embed.info('Ending…', `${E.loading}  Ending giveaway for **${gwy.prize}**…`)], flags: MessageFlags.Ephemeral });
    await endGiveaway(gwy._id.toString(), interaction.guild);
    await interaction.editReply({ embeds: [Embed.success('Done', `${E.giveaway}  Giveaway ended successfully.`)] });
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });

    const msgId = args[0];
    if (!msgId) return message.reply({ embeds: [Embed.missingArgs('gend', '!gend <message_id>') ] });
    const gwy = await Giveaway.findOne({ guildId: message.guildId, messageId: msgId, ended: false }).lean();
    if (!gwy) return message.reply({ embeds: [Embed.error('Not Found', 'No active giveaway with that message ID.')] });

    const m = await message.reply({ embeds: [Embed.info('Ending…', `${E.loading}  Ending giveaway…`)] });
    await endGiveaway(gwy._id.toString(), message.guild);
    await m.edit({ embeds: [Embed.success('Done', `${E.giveaway}  Giveaway ended.`)] });
  },
};
