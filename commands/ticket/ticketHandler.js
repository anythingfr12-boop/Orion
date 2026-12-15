// commands/ticket/ticketHandler.js  —  ALL ticket button logic
'use strict';

const {
  PermissionsBitField, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ChannelType, MessageFlags,
} = require('discord.js');
const { Ticket, TicketPanel } = require('../../models/Ticket');
const Embed   = require('../../utils/embedBuilder');
const cfg     = require('../../config/config');
const { findType } = require('../../utils/ticketPanel');
const E       = cfg.EMOJIS;

// ── Build the in-ticket action buttons ──────────────────────────────────────
function ticketActionRow(ticketId, isClaimed, showTransfer) {
  const claim = new ButtonBuilder()
    .setCustomId(`ticket_claim:${ticketId}`)
    .setLabel(isClaimed ? 'Claimed ✓' : 'Claim')
    .setStyle(isClaimed ? ButtonStyle.Success : ButtonStyle.Primary)
    .setDisabled(isClaimed);

  const close = new ButtonBuilder()
    .setCustomId(`ticket_close:${ticketId}`)
    .setLabel('Close Ticket')
    .setStyle(ButtonStyle.Danger);

  const components = [claim, close];

  if (showTransfer) {
    const transfer = new ButtonBuilder()
      .setCustomId(`ticket_transfer:${ticketId}`)
      .setLabel('Transfer to Admin')
      .setStyle(ButtonStyle.Secondary);
    components.push(transfer);
  }

  return new ActionRowBuilder().addComponents(...components);
}

function closedActionRow(ticketId) {
  const reopen = new ButtonBuilder()
    .setCustomId(`ticket_reopen:${ticketId}`)
    .setLabel('Reopen Ticket')
    .setStyle(ButtonStyle.Success);

  const del = new ButtonBuilder()
    .setCustomId(`ticket_delete:${ticketId}`)
    .setLabel('Delete Channel')
    .setStyle(ButtonStyle.Danger);

  return new ActionRowBuilder().addComponents(reopen, del);
}

// ── Transcript builder ────────────────────────────────────────────────────────
async function buildTranscript(channel) {
  try {
    const all = [];
    let before;
    for (let i = 0; i < 10; i++) {                       // up to 1000 messages
      const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
      if (!batch.size) break;
      all.push(...batch.values());
      before = batch.last().id;
      if (batch.size < 100) break;
    }
    return all.reverse().map(m => {
      const time    = new Date(m.createdTimestamp).toISOString().replace('T', ' ').substring(0, 19);
      const content = m.content || (m.embeds.length ? '[embed]' : '[attachment]');
      return `[${time}] ${m.author?.tag ?? 'Unknown'}: ${content}`;
    }).join('\n');
  } catch {
    return 'Could not fetch transcript.';
  }
}

// ── Permission helpers ────────────────────────────────────────────────────────
function canManageTicket(member, panelData, ticket) {
  if (!member) return false;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;

  // Per-type staff role snapshot wins; panel-wide staff role is only used when the ticket has none
  if (!ticket?.staffRoleId && panelData?.staffRoleId && member.roles.cache.has(panelData.staffRoleId)) return true;
  if (panelData?.adminRoleId && member.roles.cache.has(panelData.adminRoleId)) return true;

  // Also check the role IDs that were saved on the ticket itself (snapshot at open time)
  if (ticket?.staffRoleId && member.roles.cache.has(ticket.staffRoleId)) return true;
  if (ticket?.adminRoleId && member.roles.cache.has(ticket.adminRoleId)) return true;

  return false;
}

function isTicketStaff(member, panelData, ticket) {
  return canManageTicket(member, panelData, ticket);
}

function isTicketAdmin(member, panelData) {
  if (!member) return false;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  return !!(panelData?.adminRoleId && member.roles.cache.has(panelData.adminRoleId));
}

// ── Main button router ───────────────────────────────────────────────────────
async function handleButton(interaction, type, args, client) {
  const guildId = interaction.guildId;

  // ── Open new ticket ──────────────────────────────────────────────────────
  if (type === 'ticket_open') {
    const ticketType = args[0] || 'support';
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const panelData = await TicketPanel.findOne({ guildId }).lean();
    const typeDef   = panelData ? findType(panelData, ticketType) : null;
    if (panelData && !typeDef) {
      return interaction.editReply({ embeds: [Embed.error('Unknown Type', 'That ticket type no longer exists. Ask staff to refresh the panel.')] });
    }
    const staffRoleId = typeDef?.staffRoleId || panelData?.staffRoleId || null;
    const categoryId  = typeDef?.categoryId  || panelData?.categoryId  || null;
    if (!panelData) {
      return interaction.editReply({
        embeds: [Embed.error('Not Configured',
          `The ticket system has not been set up yet.\n\n` +
          `Ask an administrator to run \`/ticketpanel\` to configure it.`)],
      });
    }

    // Anti-spam: limit open tickets per user (configurable, default 1)
    const limit    = panelData.maxPerUser ?? 1;
    const openOnes = await Ticket.find({ guildId, ownerId: interaction.user.id, status: { $ne: 'closed' } }).lean();
    if (openOnes.length >= limit) {
      return interaction.editReply({
        embeds: [Embed.warn('Ticket Limit Reached',
          `You already have ${openOnes.length} open ticket(s): ${openOnes.map(t => `<#${t.channelId}>`).join(', ')}\n\n` +
          `Please use an existing ticket or close it before opening a new one.`)],
      });
    }

    // Increment counter atomically
    const updated = await TicketPanel.findOneAndUpdate(
      { guildId },
      { $inc: { ticketCounter: 1 } },
      { new: true },
    );
    const ticketNum = updated.ticketCounter;

    // Create ticket channel
    const channelName = `${ticketType.slice(0, 20)}-${String(ticketNum).padStart(4, '0')}`;
    const parent      = categoryId ?? undefined;

    const ticketChannel = await interaction.guild.channels.create({
      name:   channelName,
      type:   ChannelType.GuildText,
      parent: parent,
      permissionOverwrites: [
        { id: interaction.guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        {
          id: interaction.user.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
            PermissionsBitField.Flags.AttachFiles,
            PermissionsBitField.Flags.EmbedLinks,
          ],
        },
        ...(staffRoleId ? [{
          id: staffRoleId,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
            PermissionsBitField.Flags.ManageMessages,
            PermissionsBitField.Flags.AttachFiles,
          ],
        }] : []),
        ...(panelData.adminRoleId ? [{
          id: panelData.adminRoleId,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
            PermissionsBitField.Flags.ManageMessages,
            PermissionsBitField.Flags.ManageChannels,
          ],
        }] : []),
        {
          id: interaction.client.user.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ManageChannels,
            PermissionsBitField.Flags.EmbedLinks,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
      ],
      reason: `Ticket #${ticketNum} opened by ${interaction.user.tag}`,
    });

    // Save to DB — snapshot the role IDs so they're remembered even if panel changes later
    const ticket = await Ticket.create({
      guildId,
      channelId:    ticketChannel.id,
      ownerId:      interaction.user.id,
      type:         ticketType,
      ticketNumber: ticketNum,
      status:       'open',
      staffRoleId:  staffRoleId,
      adminRoleId:  panelData.adminRoleId || null,
    });

    // Welcome message
    const welcomeMsg = typeDef?.welcomeMessage || panelData.messages?.[ticketType] || 'A staff member will be with you shortly.';
    const welcomeEmbed = Embed.ticketWelcome(ticketType, interaction.user.id, welcomeMsg, ticketNum, interaction.guild.name, typeDef?.emoji);
    const actionRow    = ticketActionRow(ticket._id.toString(), false, false);

    const staffPing = staffRoleId ? `<@&${staffRoleId}>` : '';
    await ticketChannel.send({
      content: staffPing
        ? `${staffPing} New **${ticketType}** ticket from <@${interaction.user.id}>!`
        : `New **${ticketType}** ticket from <@${interaction.user.id}>!`,
      embeds:     [welcomeEmbed],
      components: [actionRow],
    });

    await interaction.editReply({
      embeds: [Embed.success('Ticket Created!',
        `Your ticket has been opened: <#${ticketChannel.id}>\n\n` +
        `A staff member will assist you shortly.\n` +
        `Please describe your issue in the ticket channel.`)],
    });

    // Log
    if (panelData.logChannelId) {
      const logCh = interaction.guild.channels.cache.get(panelData.logChannelId);
      if (logCh) await logCh.send({ embeds: [Embed.ticketLog('Opened', ticket, interaction.user, E.ticket)] }).catch(() => {});
    }
    return;
  }

  // ── Claim ticket ─────────────────────────────────────────────────────────
  if (type === 'ticket_claim') {
    const ticketId  = args[0];
    const panelData = await TicketPanel.findOne({ guildId }).lean();
    const ticket    = await Ticket.findById(ticketId).lean();
    const isStaff   = isTicketStaff(interaction.member, panelData, ticket);

    if (!isStaff) {
      return interaction.reply({
        embeds: [Embed.noPermission('Staff Role')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!ticket) {
      return interaction.reply({
        embeds: [Embed.error('Not Found', `This ticket no longer exists in the database.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    const updated = await Ticket.findByIdAndUpdate(
      ticketId,
      { $set: { claimedBy: interaction.user.id, status: 'claimed' } },
      { new: true },
    );

    await interaction.update({
      embeds:     [Embed.ticketWelcome(updated.type, updated.ownerId, `This ticket has been claimed by <@${interaction.user.id}>.`, updated.ticketNumber, interaction.guild.name)],
      components: [ticketActionRow(ticketId, true, isTicketAdmin(interaction.member, panelData))],
    });

    await interaction.channel.send({
      embeds: [Embed.success('Ticket Claimed',
        `<@${interaction.user.id}> has **claimed** this ticket.\n` +
        `They will assist you as soon as possible.`)],
    });

    if (panelData?.logChannelId) {
      const logCh = interaction.guild.channels.cache.get(panelData.logChannelId);
      if (logCh) await logCh.send({ embeds: [Embed.ticketLog('Claimed', updated, interaction.user, E.claim)] }).catch(() => {});
    }
    return;
  }

  // ── Close ticket ──────────────────────────────────────────────────────────
  if (type === 'ticket_close') {
    const ticketId  = args[0];
    const panelData = await TicketPanel.findOne({ guildId }).lean();
    const ticket    = await Ticket.findById(ticketId).lean();

    if (!ticket) {
      return interaction.reply({
        embeds: [Embed.error('Not Found', `This ticket no longer exists.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (ticket.status === 'closed') {
      return interaction.reply({
        embeds: [Embed.warn('Already Closed', `This ticket is already closed.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Owner can always close their own ticket; staff/admin can close any ticket
    const canClose = ticket.ownerId === interaction.user.id || isTicketStaff(interaction.member, panelData, ticket);
    if (!canClose) {
      return interaction.reply({
        embeds: [Embed.error('Access Denied',
          `Only the **ticket owner** or **staff** can close this ticket.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply();

    await Ticket.findByIdAndUpdate(ticketId, {
      $set: { status: 'closed', closedBy: interaction.user.id, closedAt: new Date() },
    });

    // Save transcript to log channel
    if (panelData?.logChannelId) {
      const logCh = interaction.guild.channels.cache.get(panelData.logChannelId);
      if (logCh) {
        await logCh.send({ embeds: [Embed.ticketLog('Closed', { ...ticket, status: 'closed' }, interaction.user, E.close)] }).catch(() => {});

        try {
          const transcript = await buildTranscript(interaction.channel);
          const buf = Buffer.from(transcript, 'utf-8');
          await logCh.send({
            content: `Transcript for ticket **#${String(ticket.ticketNumber).padStart(4, '0')}**:`,
            files: [{ attachment: buf, name: `ticket-${String(ticket.ticketNumber).padStart(4, '0')}.txt` }],
          });
        } catch (_) {}
      }
    }

    // Lock the channel so owner can't send messages, but channel stays visible for review
    await interaction.channel.permissionOverwrites.edit(ticket.ownerId, {
      SendMessages: false,
    }).catch(() => {});

    await interaction.editReply({
      embeds: [Embed.warn('Ticket Closed',
        `Ticket closed by <@${interaction.user.id}>.\n` +
        `A transcript has been saved to the log channel.\n\n` +
        `Use **Reopen Ticket** to reopen, or **Delete Channel** to permanently remove this channel.`)],
      components: [closedActionRow(ticketId)],
    });
    return;
  }

  // ── Reopen ticket ─────────────────────────────────────────────────────────
  if (type === 'ticket_reopen') {
    const ticketId  = args[0];
    const panelData = await TicketPanel.findOne({ guildId }).lean();
    const ticket    = await Ticket.findById(ticketId).lean();

    if (!isTicketStaff(interaction.member, panelData, ticket)) {
      return interaction.reply({
        embeds: [Embed.noPermission('Staff Role')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const updated = await Ticket.findByIdAndUpdate(
      ticketId,
      { $set: { status: 'open', closedBy: null, closedAt: null } },
      { new: true },
    );
    if (!updated) {
      return interaction.reply({
        embeds: [Embed.error('Not Found', `Ticket not found.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Re-allow the owner to send messages
    await interaction.channel.permissionOverwrites.edit(updated.ownerId, {
      ViewChannel:  true,
      SendMessages: true,
    }).catch(() => {});

    await interaction.update({
      embeds:     [Embed.ticketWelcome(updated.type, updated.ownerId, 'This ticket has been reopened.', updated.ticketNumber, interaction.guild.name)],
      components: [ticketActionRow(ticketId, false, isTicketAdmin(interaction.member, panelData))],
    });

    await interaction.channel.send({
      embeds: [Embed.success('Ticket Reopened',
        `<@${interaction.user.id}> has **reopened** this ticket.\n` +
        `<@${updated.ownerId}> — please describe your updated issue.`)],
    });

    if (panelData?.logChannelId) {
      const logCh = interaction.guild.channels.cache.get(panelData.logChannelId);
      if (logCh) await logCh.send({ embeds: [Embed.ticketLog('Reopened', updated, interaction.user, E.reopen)] }).catch(() => {});
    }
    return;
  }

  // ── Delete channel ────────────────────────────────────────────────────────
  if (type === 'ticket_delete') {
    const ticketId  = args[0];
    const panelData = await TicketPanel.findOne({ guildId }).lean();
    const ticket    = await Ticket.findById(ticketId).lean();

    if (!isTicketStaff(interaction.member, panelData, ticket)) {
      return interaction.reply({
        embeds: [Embed.noPermission('Staff Role')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      embeds: [Embed.warn('Deleting Channel',
        `<@${interaction.user.id}> is deleting this ticket channel.\n` +
        `The channel will be permanently removed in **3 seconds**.`)],
    });

    if (panelData?.logChannelId) {
      const logCh = interaction.guild.channels.cache.get(panelData.logChannelId);
      if (logCh) await logCh.send({ embeds: [Embed.ticketLog('Deleted', { ...ticket, status: 'closed' }, interaction.user, E.delete)] }).catch(() => {});
    }

    setTimeout(async () => {
      await interaction.channel.delete(`Ticket deleted by ${interaction.user.tag}`).catch(() => {});
    }, 3_000);
    return;
  }

  // ── Transfer to admin ─────────────────────────────────────────────────────
  if (type === 'ticket_transfer') {
    const ticketId  = args[0];
    const panelData = await TicketPanel.findOne({ guildId }).lean();
    const ticket    = await Ticket.findById(ticketId).lean();

    if (!isTicketStaff(interaction.member, panelData, ticket)) {
      return interaction.reply({
        embeds: [Embed.noPermission('Staff Role')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!panelData?.adminRoleId) {
      return interaction.reply({
        embeds: [Embed.error('Not Configured',
          `No admin role is set.\n\n` +
          `Run \`/ticketpanel\` and set the \`adminrole\` option.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!ticket) {
      return interaction.reply({
        embeds: [Embed.error('Not Found', `Ticket not found.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      embeds: [Embed.warn('Ticket Escalated',
        `This ticket has been escalated to <@&${panelData.adminRoleId}> by <@${interaction.user.id}>.\n` +
        `An admin will assist you shortly.`)],
    });

    await interaction.channel.send({
      content: `<@&${panelData.adminRoleId}> This ticket needs admin attention.`,
    });

    if (panelData?.logChannelId) {
      const logCh = interaction.guild.channels.cache.get(panelData.logChannelId);
      if (logCh) await logCh.send({ embeds: [Embed.ticketLog('Transferred to Admin', ticket, interaction.user, E.transfer)] }).catch(() => {});
    }
    return;
  }
}

module.exports = { handleButton, ticketActionRow, isTicketStaff };
