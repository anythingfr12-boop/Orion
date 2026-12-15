// commands/ticket/ticketadd.js  —  Add a user to the current ticket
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
    .setName('ticketadd')
    .setDescription(`Add a user to the current ticket`)
    .addUserOption(o => o.setName('user').setDescription('User to add').setRequired(true)),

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

    const target = interaction.options.getMember('user');
    if (!target) {
      return interaction.reply({
        embeds: [Embed.error('Not Found', `${E.error}  That user is not in this server.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.channel.permissionsFor(target).has(PermissionsBitField.Flags.ViewChannel)) {
      return interaction.reply({
        embeds: [Embed.warn('Already Added', `${E.warn}  <@${target.id}> already has access to this ticket.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.channel.permissionOverwrites.edit(target, {
      ViewChannel:        true,
      SendMessages:       true,
      ReadMessageHistory: true,
      AttachFiles:        true,
    });

    await interaction.reply({
      embeds: [Embed.success('User Added',
        `${E.add_user}  <@${target.id}> has been added to this ticket.\n${E.info}  They can now see and send messages here.`)],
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

    const target = message.mentions.members.first();
    if (!target) {
      return message.reply({
        embeds: [Embed.missingArgs('ticketadd', '!ticketadd <@user>', 'Mention a user to add to this ticket.')],
      });
    }

    await message.channel.permissionOverwrites.edit(target, {
      ViewChannel: true, SendMessages: true, ReadMessageHistory: true,
    });

    await message.reply({
      embeds: [Embed.success('User Added', `${E.add_user}  <@${target.id}> has been added to this ticket.`)],
    });
  },
};
