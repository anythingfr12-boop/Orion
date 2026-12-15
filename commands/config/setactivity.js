// commands/config/setactivity.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, ActivityType, MessageFlags } = require('discord.js');
const Embed     = require('../../utils/embedBuilder');
const BotConfig = require('../../models/BotConfig');
const cfg       = require('../../config/config');
const E   = cfg.EMOJIS;

const TYPE_MAP = {
  WATCHING:   ActivityType.Watching,
  PLAYING:    ActivityType.Playing,
  LISTENING:  ActivityType.Listening,
  COMPETING:  ActivityType.Competing,
};

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setactivity')
    .setDescription(`Set the bot's activity/presence status`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addStringOption(o => o.setName('text').setDescription('Activity text (leave blank to reset to default rotation)').setRequired(false).setMaxLength(128))
    .addStringOption(o =>
      o.setName('type').setDescription('Activity type (default: WATCHING)').setRequired(false)
        .addChoices(
          { name: 'Watching',  value: 'WATCHING'  },
          { name: 'Playing',   value: 'PLAYING'   },
          { name: 'Listening', value: 'LISTENING' },
          { name: 'Competing', value: 'COMPETING' },
        )),

  async execute(interaction) {
    const text = interaction.options.getString('text');
    const type = interaction.options.getString('type') ?? 'WATCHING';

    await BotConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: { activity: { text: text ?? null, type } } },
      { upsert: true },
    );

    if (text) {
      interaction.client.user.setActivity(text, { type: TYPE_MAP[type] });
    } else {
      interaction.client.user.setActivity('/help', { type: ActivityType.Watching });
    }

    await interaction.reply({
      embeds: [Embed.success('Activity Updated',
        text
          ? `${E.config}  Bot activity set to:\n> **${type}** ${text}`
          : `${E.config}  Activity reset to default rotation.`)],
      flags: MessageFlags.Ephemeral,
    });
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    const type = ['WATCHING','PLAYING','LISTENING','COMPETING'].includes(args[0]?.toUpperCase())
      ? args.shift().toUpperCase() : 'WATCHING';
    const text = args.join(' ').trim() || null;
    await BotConfig.findOneAndUpdate({ key: 'global' }, { $set: { activity: { text, type } } }, { upsert: true });
    if (text) message.client.user.setActivity(text, { type: TYPE_MAP[type] });
    await message.reply({ embeds: [Embed.success('Activity Updated', text ? `> **${type}** ${text}` : 'Reset to default.')] });
  },
};
