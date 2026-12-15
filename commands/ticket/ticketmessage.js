// commands/ticket/ticketmessage.js  —  Configure per-type welcome messages
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { TicketPanel } = require('../../models/Ticket');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

const VALID_TYPES = ['support', 'donate', 'partner', 'report', 'other'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticketmessage')
    .setDescription(`Set the welcome message for a ticket type`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addStringOption(o =>
      o.setName('type').setDescription('Ticket type').setRequired(true)
        .addChoices(
          { name: 'Support', value: 'support' },
          { name: 'Donate',  value: 'donate'  },
          { name: 'Partner', value: 'partner' },
          { name: 'Report',  value: 'report'  },
          { name: 'Other',   value: 'other'   },
        ))
    .addStringOption(o => o.setName('message').setDescription('Welcome message text').setRequired(true).setMaxLength(512)),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });
    }

    const type = interaction.options.getString('type');
    const msg  = interaction.options.getString('message');

    await TicketPanel.findOneAndUpdate(
      { guildId: interaction.guildId },
      { $set: { [`messages.${type}`]: msg } },
      { upsert: true },
    );

    await interaction.reply({
      embeds: [Embed.success('Welcome Message Updated',
        `${E.ticket}  The **${type}** ticket welcome message has been set to:\n\n> ${msg}`)],
      flags: MessageFlags.Ephemeral,
    });
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });
    }

    const type = args[0]?.toLowerCase();
    if (!type || !VALID_TYPES.includes(type)) {
      return message.reply({
        embeds: [Embed.missingArgs(
          'ticketmessage',
          '!ticketmessage <type> <message>',
          `Invalid or missing ticket type.\n\n${E.info}  Valid types: \`${VALID_TYPES.join('`, `')}\``,
        )],
      });
    }

    const msg = args.slice(1).join(' ').trim();
    if (!msg) {
      return message.reply({
        embeds: [Embed.missingArgs('ticketmessage', '!ticketmessage <type> <message>', 'You must provide a welcome message.')],
      });
    }

    if (msg.length > 512) {
      return message.reply({
        embeds: [Embed.invalidArg('message', 'Must be 512 characters or fewer.', `${msg.length} chars`)],
      });
    }

    await TicketPanel.findOneAndUpdate(
      { guildId: message.guildId },
      { $set: { [`messages.${type}`]: msg } },
      { upsert: true },
    );

    await message.reply({
      embeds: [Embed.success('Welcome Message Updated',
        `${E.ticket}  The **${type}** ticket welcome message has been set to:\n\n> ${msg}`)],
    });
  },
};
