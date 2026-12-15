// commands/messages/msgdecrease.js  —  Remove a member's message count
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const { adjust } = require('../../utils/msgCounter');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

const SIGN  = -1;
const MAX   = 1_000_000;
const USAGE = '!msgdecrease @user [amount]';

async function apply(guildId, userId, amount) {
  const total = await adjust(guildId, userId, SIGN * amount);
  return Embed.success('Message Count Updated',
    `${E.messages}  ${SIGN > 0 ? 'Added' : 'Removed'} **${amount.toLocaleString()}** ${SIGN > 0 ? 'to' : 'from'} <@${userId}>. They now have **${total.toLocaleString()}**.`);
}

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  data: new SlashCommandBuilder()
    .setName('msgdecrease')
    .setDescription('Remove a member\'s counted messages')
    .addUserOption(o => o.setName('user').setDescription('Member').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('How many (default 1)').setMinValue(1).setMaxValue(MAX)),

  async execute(interaction) {
    if (!await isGwyManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager or Administrator')], flags: MessageFlags.Ephemeral });
    const user   = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount') ?? 1;
    await tempReply(interaction, { embeds: [await apply(interaction.guildId, user.id, amount)] });
  },

  async executePrefix(message, args) {
    if (!await isGwyManagerOrAdmin(message.member, message.guildId))
      return message.reply({ embeds: [Embed.noPermission('Giveaway Manager or Administrator')] });

    const id = args[0]?.replace(/\D/g, '');
    if (!id || !/^\d{17,20}$/.test(id))
      return message.reply({ embeds: [Embed.missingArgs('msgdecrease', USAGE)] });

    const amount = args[1] === undefined ? 1 : Number(args[1]);
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX)
      return message.reply({ embeds: [Embed.invalidArg('amount', `a whole number from 1 to ${MAX.toLocaleString()}`, args[1])] });

    await tempReply(message, { embeds: [await apply(message.guildId, id, amount)] });
  },
};
