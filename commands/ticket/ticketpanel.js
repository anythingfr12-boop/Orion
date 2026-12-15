// commands/ticket/ticketpanel.js  —  Post/update the ticket panel
'use strict';
const {
  SlashCommandBuilder, PermissionsBitField, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { TicketPanel } = require('../../models/Ticket');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

const { postPanel, buildPanelComponents } = require('../../utils/ticketPanel');

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('ticketpanel')
    .setDescription(`Post or refresh the ticket panel in a channel`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to post the panel in').setRequired(true))
    .addStringOption(o => o.setName('title').setDescription('Panel title').setRequired(false))
    .addStringOption(o => o.setName('description').setDescription('Panel description').setRequired(false))
    .addStringOption(o => o.setName('gif').setDescription('GIF/image URL (leave blank to use default)').setRequired(false))
    .addRoleOption(o => o.setName('staffrole').setDescription('Staff role that can manage tickets').setRequired(false))
    .addRoleOption(o => o.setName('adminrole').setDescription('Admin role that can transfer tickets').setRequired(false))
    .addChannelOption(o => o.setName('category').setDescription('Category to create ticket channels under').setRequired(false))
    .addChannelOption(o => o.setName('logchannel').setDescription('Channel to log ticket actions').setRequired(false)),

  async execute(interaction) {
    const isAdmin = await can(interaction.member, 'ticketpanel');
    if (!isAdmin) {
      return interaction.reply({
        embeds: [Embed.noPermission('Administrator')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel    = interaction.options.getChannel('channel');
    const title      = interaction.options.getString('title')       ?? 'Support Center';
    const desc       = interaction.options.getString('description') ?? 'Select a button below to open a ticket. Our team will assist you shortly.';
    const gif        = interaction.options.getString('gif');
    const staffRole  = interaction.options.getRole('staffrole');
    const adminRole  = interaction.options.getRole('adminrole');
    const category   = interaction.options.getChannel('category');
    const logChannel = interaction.options.getChannel('logchannel');

    // Validate: bot can send in channel
    if (!channel.permissionsFor(interaction.guild.members.me).has([PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.EmbedLinks])) {
      return interaction.editReply({
        embeds: [Embed.error('Missing Bot Permission',
          `${E.error}  I don't have permission to send messages in <#${channel.id}>.\n${E.info}  Please give me \`Send Messages\` and \`Embed Links\` permissions.`)],
      });
    }

    // Validate the GIF URL if one was provided
    if (gif !== null && gif !== '') {
      try {
        const u = new URL(gif);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Invalid protocol');
      } catch {
        return interaction.editReply({
          embeds: [Embed.error('Invalid GIF URL',
            `${E.error}  The URL you provided is not valid.\n\n` +
            `${E.info}  Make sure it starts with \`https://\`.\n` +
            `${E.warn}  If using a Discord server GIF, right-click the image → **Copy Link** and paste the full URL.`)],
        });
      }
    }

    const panelData = await TicketPanel.findOneAndUpdate(
      { guildId: interaction.guildId },
      {
        $set: {
          panelChannelId: channel.id,
          panelTitle:     title,
          panelDesc:      desc,
          ...(gif        !== null ? { panelGifUrl:   gif           } : {}),
          ...(staffRole            ? { staffRoleId:   staffRole.id  } : {}),
          ...(adminRole            ? { adminRoleId:   adminRole.id  } : {}),
          ...(category             ? { categoryId:    category.id   } : {}),
          ...(logChannel           ? { logChannelId:  logChannel.id } : {}),
        },
      },
      { upsert: true, new: true },
    );

    await postPanel(interaction.guild, panelData, channel);

    await interaction.editReply({
      embeds: [Embed.success('Ticket Panel Posted!',
        `${E.ticket}  Panel posted in <#${channel.id}>.\n\n` +
        `${E.info}  Configure ticket messages with \`/ticketmessage\`.\n` +
        `${E.config}  Staff Role: ${staffRole ? `<@&${staffRole.id}>` : '`Not set`'}\n` +
        `${E.shield}  Admin Role: ${adminRole ? `<@&${adminRole.id}>` : '`Not set`'}\n` +
        `${E.log}  Log Channel: ${logChannel ? `<#${logChannel.id}>` : '`Not set`'}`)],
    });
  },

  async executePrefix(message, args) {
    if (!(await can(message.member, 'ticketpanel'))) {
      return message.reply({ embeds: [Embed.noPermission('Ticket Panel access')] });
    }

    const channel = message.mentions.channels.first();
    if (!channel) {
      return message.reply({
        embeds: [Embed.missingArgs('ticketpanel', '!ticketpanel <#channel>', 'You must mention a channel to post the panel in.')],
      });
    }

    const panelData = await TicketPanel.findOneAndUpdate(
      { guildId: message.guildId },
      { $set: { panelChannelId: channel.id } },
      { upsert: true, new: true },
    );

    await postPanel(message.guild, panelData, channel);

    await message.reply({
      embeds: [Embed.success('Panel Posted!',
        `${E.ticket}  Ticket panel posted in <#${channel.id}>.\n` +
        `${E.info}  Use \`/ticketpanel\` for full configuration options (staff role, admin role, GIF, etc.)`)],
    });
  },

  };
