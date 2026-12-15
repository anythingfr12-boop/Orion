// commands/utility/channelinfo.js
'use strict';
const { SlashCommandBuilder, ChannelType } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

const CHANNEL_TYPE_LABEL = {
  [ChannelType.GuildText]:          `${E.ch_text} Text Channel`,
  [ChannelType.GuildVoice]:         `${E.voice} Voice Channel`,
  [ChannelType.GuildCategory]:      `${E.category} Category`,
  [ChannelType.GuildAnnouncement]:  `${E.ch_announce} Announcement Channel`,
  [ChannelType.GuildStageVoice]:    `${E.ch_stage} Stage Channel`,
  [ChannelType.GuildForum]:         `${E.ch_forum} Forum Channel`,
  [ChannelType.GuildThread]:        `${E.ch_thread} Thread`,
  [ChannelType.PublicThread]:       `${E.ch_thread} Public Thread`,
  [ChannelType.PrivateThread]:      `${E.ch_private} Private Thread`,
};

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases: ['chaninfo', 'ci', 'channel'],

  data: new SlashCommandBuilder()
    .setName('channelinfo')
    .setDescription(`View detailed information about a channel`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to inspect (default: current)').setRequired(false)),

  async execute(interaction) {
    const ch = interaction.options.getChannel('channel') ?? interaction.channel;
    await interaction.reply({ embeds: [buildEmbed(ch)] });
  },

  async executePrefix(message, args) {
    const ch = message.mentions.channels.first() ??
      (args[0] ? message.guild.channels.cache.get(args[0]) : null) ??
      message.channel;
    await message.reply({ embeds: [buildEmbed(ch)] });
  },
};

function buildEmbed(channel) {
  const typeLabel = CHANNEL_TYPE_LABEL[channel.type] ?? `Type ${channel.type}`;
  const isText = channel.isTextBased?.();
  const isVoice = channel.isVoiceBased?.();

  const fields = [
    { name: `${E.id}  Channel ID`,    value: `\`${channel.id}\``,                                                   inline: true  },
    { name: `${E.info}  Type`,        value: typeLabel,                                                              inline: true  },
    { name: `${E.calendar}  Created`, value: `<t:${Math.floor(channel.createdTimestamp / 1000)}:F>`,                 inline: false },
  ];

  if (channel.parent) fields.push({ name: `${E.category}  Category`, value: `\`${channel.parent.name}\``, inline: true });
  if (isText && channel.topic) fields.push({ name: `${E.pencil}  Topic`, value: channel.topic.slice(0, 256), inline: false });
  if (isText) fields.push({ name: `${E.clock}  Slowmode`, value: channel.rateLimitPerUser ? `**${channel.rateLimitPerUser}s** delay` : 'Off', inline: true });
  if (isText) fields.push({ name: `${E.lock}  NSFW`, value: channel.nsfw ? `${E.yes} Yes` : `${E.no} No`, inline: true });
  if (isVoice && channel.bitrate) fields.push({ name: `${E.bitrate}  Bitrate`, value: `**${channel.bitrate / 1000}kbps**`, inline: true });
  if (isVoice && channel.userLimit) fields.push({ name: `${E.members}  User Limit`, value: `**${channel.userLimit}**`, inline: true });

  fields.push({ name: `${E.shield}  Permission Overwrites`, value: `**${channel.permissionOverwrites?.cache?.size ?? 0}** overwrites`, inline: true });

  return Embed.raw(cfg.COLORS.UTILITY)
    .setTitle(`${E.channel}  Channel Info  —  ${channel.name}`)
    .addFields(fields)
    .setFooter({ text: `${cfg.BOT_NAME}  •  Channel: #${channel.name}` })
    .setTimestamp();
}
