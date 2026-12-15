// commands/ticket/ticketrename.js  —  Rename the current ticket channel
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { Ticket, TicketPanel } = require('../../models/Ticket');
const { isTicketStaff } = require('./ticketHandler');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.TICKET,
  data: new SlashCommandBuilder()
    .setName('ticketrename')
    .setDescription(`Rename the current ticket channel`)
    .addStringOption(o => o.setName('name').setDescription('New channel name').setRequired(true).setMaxLength(90)),

  async execute(interaction) {
    const panelData = await TicketPanel.findOne({ guildId: interaction.guildId }).lean();
    if (!isTicketStaff(interaction.member, panelData)) {
      return interaction.reply({ embeds: [Embed.noPermission('Staff Role')], flags: MessageFlags.Ephemeral });
    }

    const ticket = await Ticket.findOne({ channelId: interaction.channelId, status: { $ne: 'closed' } }).lean();
    if (!ticket) {
      return interaction.reply({
        embeds: [Embed.error('Not a Ticket', `${E.error}  This command can only be used inside an open ticket channel.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    const name = interaction.options.getString('name').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    if (!name) {
      return interaction.reply({
        embeds: [Embed.invalidArg('name', 'Channel names can only contain letters, numbers, and hyphens.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.channel.setName(name, `Renamed by ${interaction.user.tag}`);
    await interaction.reply({
      embeds: [Embed.success('Channel Renamed',
        `${E.rename}  This ticket channel has been renamed to \`${name}\`.`)],
    });
  },

  async executePrefix(message, args) {
    const panelData = await TicketPanel.findOne({ guildId: message.guildId }).lean();
    if (!isTicketStaff(message.member, panelData)) {
      return message.reply({ embeds: [Embed.noPermission('Staff Role')] });
    }

    const ticket = await Ticket.findOne({ channelId: message.channelId, status: { $ne: 'closed' } }).lean();
    if (!ticket) {
      return message.reply({ embeds: [Embed.error('Not a Ticket', `${E.error}  This command can only be used inside an open ticket channel.`)] });
    }

    const name = args.join('-').toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!name) {
      return message.reply({
        embeds: [Embed.missingArgs('ticketrename', '!ticketrename <name>', 'Provide a new name for this ticket channel.')],
      });
    }

    await message.channel.setName(name, `Renamed by ${message.author.tag}`);
    await message.reply({ embeds: [Embed.success('Channel Renamed', `${E.rename}  Renamed to \`${name}\`.`)] });
  },
};
