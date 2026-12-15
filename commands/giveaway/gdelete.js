// commands/giveaway/gdelete.js  —  Permanently delete a giveaway record
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Giveaway = require('../../models/Giveaway');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const modLog   = require('../../utils/modLog');
const cfg      = require('../../config/config');
const E        = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  data: new SlashCommandBuilder()
    .setName('gdelete')
    .setDescription('Delete a giveaway record (also tries to delete the message)')
    .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    const msgId = interaction.options.getString('message_id');
    const gwy   = await Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId }).lean();
    if (!gwy) return interaction.reply({ embeds: [Embed.error('Not Found', 'No giveaway with that message ID.')], flags: MessageFlags.Ephemeral });

    await Giveaway.deleteOne({ _id: gwy._id });

    try {
      const ch  = interaction.guild.channels.cache.get(gwy.channelId);
      const msg = ch ? await ch.messages.fetch(gwy.messageId).catch(() => null) : null;
      if (msg) await msg.delete().catch(() => {});
    } catch (_) {}

    await tempReply(interaction, { embeds: [Embed.success('Deleted', `${E.delete}  Giveaway **${gwy.prize}** has been deleted.`)], flags: MessageFlags.Ephemeral });
    await modLog.sendGwyLog(interaction.guild, Embed.log('Giveaway Deleted', E.delete, [
      { name: `${E.trophy}  Prize`,    value: gwy.prize,                       inline: true },
      { name: `${E.mod}  Deleted by`,  value: `<@${interaction.user.id}>`,     inline: true },
    ]));
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });
    const msgId = args[0];
    if (!msgId) return message.reply({ embeds: [Embed.missingArgs('gdelete', '!gdelete <message_id>')] });
    const gwy = await Giveaway.findOne({ guildId: message.guildId, messageId: msgId }).lean();
    if (!gwy) return message.reply({ embeds: [Embed.error('Not Found', '')] });
    await Giveaway.deleteOne({ _id: gwy._id });
    try {
      const ch  = message.guild.channels.cache.get(gwy.channelId);
      const msg = ch ? await ch.messages.fetch(gwy.messageId).catch(() => null) : null;
      if (msg) await msg.delete().catch(() => {});
    } catch (_) {}
    await tempReply(message, { embeds: [Embed.success('Deleted', `${E.delete}  Giveaway **${gwy.prize}** deleted.`)] });
  },
};
