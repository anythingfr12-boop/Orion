// commands/giveaway/gresume.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Giveaway = require('../../models/Giveaway');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const { refreshGiveawayMessage } = require('../../utils/giveawayHelper');
const modLog   = require('../../utils/modLog');
const cfg      = require('../../config/config');
const E        = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  data: new SlashCommandBuilder()
    .setName('gresume')
    .setDescription('Resume a paused giveaway')
    .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    const msgId = interaction.options.getString('message_id');
    const gwy   = await Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId, ended: false }).lean();
    if (!gwy) return interaction.reply({ embeds: [Embed.error('Not Found', 'No active giveaway with that message ID.')], flags: MessageFlags.Ephemeral });
    if (!gwy.paused) return interaction.reply({ embeds: [Embed.warn('Not Paused', 'This giveaway is not paused.')], flags: MessageFlags.Ephemeral });

    await Giveaway.updateOne({ _id: gwy._id }, { paused: false });

    await refreshGiveawayMessage(interaction.guild, gwy._id);

    await tempReply(interaction, { embeds: [Embed.success('Giveaway Resumed', `${E.giveaway}  **${gwy.prize}** is now accepting entries again!`)], flags: MessageFlags.Ephemeral });
    await modLog.sendGwyLog(interaction.guild, Embed.log('Giveaway Resumed', E.giveaway, [
      { name: `${E.trophy}  Prize`,    value: gwy.prize,                       inline: true },
      { name: `${E.mod}  Resumed by`,  value: `<@${interaction.user.id}>`,     inline: true },
    ]));
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });
    const msgId = args[0];
    if (!msgId) return message.reply({ embeds: [Embed.missingArgs('gresume', '!gresume <message_id>')] });
    const gwy = await Giveaway.findOne({ guildId: message.guildId, messageId: msgId, ended: false }).lean();
    if (!gwy) return message.reply({ embeds: [Embed.error('Not Found', '')] });
    if (!gwy.paused) return message.reply({ embeds: [Embed.warn('Not Paused', '')] });
    await Giveaway.updateOne({ _id: gwy._id }, { paused: false });
    await refreshGiveawayMessage(message.guild, gwy._id);
    await tempReply(message, { embeds: [Embed.success('Resumed', `${E.giveaway}  **${gwy.prize}** resumed.`)] });
  },
};
