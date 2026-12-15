// commands/ticket/ticketremove.js  —  Remove a user from the current ticket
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
    .setName('ticketremove')
    .setDescription(`Remove a user from the current ticket`)
    .addUserOption(o => o.setName('user').setDescription('User to remove').setRequired(true)),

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

    if (target.id === ticket.ownerId) {
      return interaction.reply({
        embeds: [Embed.error('Cannot Remove Owner', `${E.error}  You cannot remove the ticket owner.\n${E.info}  Close the ticket instead.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.channel.permissionOverwrites.delete(target).catch(() => {});

    await interaction.reply({
      embeds: [Embed.success('User Removed',
        `${E.remove_user}  <@${target.id}> has been removed from this ticket.\n${E.info}  They can no longer see this channel.`)],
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
        embeds: [Embed.missingArgs('ticketremove', '!ticketremove <@user>', 'Mention a user to remove from this ticket.')],
      });
    }

    if (target.id === ticket.ownerId) {
      return message.reply({ embeds: [Embed.error('Cannot Remove Owner', `${E.error}  You cannot remove the ticket owner.`)] });
    }

    await message.channel.permissionOverwrites.delete(target).catch(() => {});
    await message.reply({ embeds: [Embed.success('User Removed', `${E.remove_user}  <@${target.id}> has been removed from this ticket.`)] });
  },
};
