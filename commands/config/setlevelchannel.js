'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed      = require('../../utils/embedBuilder');
const GuildModel = require('../../models/Guild');
const cfg        = require('../../config/config');
const E          = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setlevelchannel')
    .setDescription('Set the channel where level-up announcements are sent.')
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addChannelOption(o =>
      o.setName('channel')
        .setDescription('Level-up announcement channel (omit to reset to current channel)')
        .setRequired(false),
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    await GuildModel.findOneAndUpdate(
      { guildId: interaction.guildId },
      { levelChannelId: channel?.id ?? null },
      { upsert: true },
    );

    return interaction.reply({
      embeds: [Embed.success(
        channel ? 'Level Channel Set' : 'Level Channel Reset',
        channel
          ? `${E.level_channel}  Level-up messages will go to ${channel}.`
          : `${E.info}  Level-up messages will be sent in the channel where the member is active.`,
      )],
      flags: MessageFlags.Ephemeral,
    });
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });

    const channel = message.mentions.channels.first() ?? null;
    await GuildModel.findOneAndUpdate(
      { guildId: message.guildId },
      { levelChannelId: channel?.id ?? null },
      { upsert: true },
    );

    return message.reply({
      embeds: [Embed.success(
        channel ? 'Level Channel Set' : 'Level Channel Reset',
        channel
          ? `${E.level_channel}  Level-up messages will go to ${channel}.`
          : `${E.info}  Level-up messages will be sent where the member is active.`,
      )],
    });
  },
};
