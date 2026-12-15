// commands/giveaway/greroll.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const Giveaway = require('../../models/Giveaway');
const { drawWinners, effectiveEntries } = require('../../utils/giveawayHelper');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const modLog   = require('../../utils/modLog');
const cfg      = require('../../config/config');
const E        = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  aliases:  ['gr'],
  data: new SlashCommandBuilder()
    .setName('greroll')
    .setDescription('Reroll winner(s) for an ended giveaway')
    .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true))
    .addIntegerOption(o => o.setName('count').setDescription('How many new winners to draw').setMinValue(1).setMaxValue(20))
    .addUserOption(o => o.setName('exclude').setDescription('Exclude a specific user from the reroll')),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    await interaction.deferReply();
    const msgId   = interaction.options.getString('message_id');
    const count   = interaction.options.getInteger('count') ?? 1;
    const exclude = interaction.options.getUser('exclude');

    const gwy = await Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId, ended: true }).lean();
    if (!gwy) return interaction.editReply({ embeds: [Embed.error('Not Found', 'No ended giveaway with that message ID.')] });
    if (!gwy.entries.length) return interaction.editReply({ embeds: [Embed.error('No Entries', 'This giveaway had no entries.')] });

    let pool = await effectiveEntries(interaction.guild, gwy); // current roles only
    if (exclude) {
      pool = pool.filter(id => id !== exclude.id);
      if (!pool.length) return interaction.editReply({ embeds: [Embed.error('Empty Pool', `After excluding **${exclude.username}**, no entries remain.`)] });
    }

    await interaction.guild.members.fetch({ user: [...new Set(pool)] }).catch(() => {});
    const newWinners = drawWinners(pool, count, interaction.guild);
    if (!newWinners.length) return interaction.editReply({ embeds: [Embed.error('No Valid Members', 'All pool members have left the server.')] });

    const mentions = newWinners.map(id => `<@${id}>`).join(', ');
    await Giveaway.updateOne({ _id: gwy._id }, { winnerIds: newWinners });

    await interaction.editReply({
      embeds: [Embed.success('Rerolled!',
        `${E.crown}  New winner(s) for **${gwy.prize}**:\n${mentions}` +
        (exclude ? `\n${E.info}  Excluded: **${exclude.username}**` : ''))],
    });

    await modLog.sendGwyLog(interaction.guild, Embed.log('Giveaway Rerolled', E.crown, [
      { name: `${E.trophy}  Prize`,        value: gwy.prize,                         inline: true  },
      { name: `${E.crown}  New Winner(s)`, value: mentions,                          inline: false },
      { name: `${E.mod}  Rerolled by`,     value: `<@${interaction.user.id}>`,       inline: true  },
      ...(exclude ? [{ name: `${E.info}  Excluded`, value: `<@${exclude.id}>`, inline: true }] : []),
    ]));
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });

    const msgId   = args[0];
    const count   = parseInt(args[1]) || 1;
    const exclude = message.mentions.users.first();
    if (!msgId) return message.reply({ embeds: [Embed.missingArgs('greroll', '!greroll <message_id> [count] [@exclude]')] });

    const gwy = await Giveaway.findOne({ guildId: message.guildId, messageId: msgId, ended: true }).lean();
    if (!gwy) return message.reply({ embeds: [Embed.error('Not Found', 'No ended giveaway with that message ID.')] });
    if (!gwy.entries.length) return message.reply({ embeds: [Embed.error('No Entries', '')] });

    let pool = await effectiveEntries(message.guild, gwy);
    if (exclude) pool = pool.filter(id => id !== exclude.id);
    await message.guild.members.fetch({ user: [...new Set(pool)] }).catch(() => {});
    const newWinners = drawWinners(pool, count, message.guild);
    if (!newWinners.length) return message.reply({ embeds: [Embed.error('No Valid Members', '')] });

    const mentions = newWinners.map(id => `<@${id}>`).join(', ');
    await Giveaway.updateOne({ _id: gwy._id }, { winnerIds: newWinners });
    await message.reply({ embeds: [Embed.success('Rerolled!', `${E.crown}  New winner(s) for **${gwy.prize}**:\n${mentions}`)] });

    await modLog.sendGwyLog(message.guild, Embed.log('Giveaway Rerolled', E.crown, [
      { name: `${E.trophy}  Prize`,        value: gwy.prize,                 inline: true  },
      { name: `${E.crown}  New Winner(s)`, value: mentions,                  inline: false },
      { name: `${E.mod}  Rerolled by`,     value: `<@${message.author.id}>`, inline: true  },
    ]));
  },
};
