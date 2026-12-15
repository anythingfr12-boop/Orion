// commands/config/setmsgchannel.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, ChannelType, MessageFlags } = require('discord.js');
const Embed      = require('../../utils/embedBuilder');
const GuildModel = require('../../models/Guild');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  aliases: ['setmsgch'],

  data: new SlashCommandBuilder()
    .setName('setmsgchannel')
    .setDescription(`Configure channels where messages are counted toward the msg-count stat`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addStringOption(o => o.setName('action').setDescription('Action').setRequired(true)
      .addChoices(
        { name: 'add  — whitelist a channel', value: 'add' },
        { name: 'remove  — remove from whitelist', value: 'remove' },
        { name: 'clear  — count messages in ALL channels', value: 'clear' },
        { name: 'list  — show whitelisted channels', value: 'list' },
      ))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to add/remove').setRequired(false)
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')], flags: MessageFlags.Ephemeral });

    const action  = interaction.options.getString('action');
    const channel = interaction.options.getChannel('channel');
    return _handle(interaction, action, channel, interaction.guildId, false);
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });

    const action  = args[0]?.toLowerCase();
    const channel = message.mentions.channels.first() ?? null;
    if (!['add', 'remove', 'clear', 'list'].includes(action))
      return message.reply({ embeds: [Embed.warn('Usage', `${E.warn}  \`setmsgchannel <add|remove|clear|list> [#channel]\``)] });
    return _handle(message, action, channel, message.guildId, true);
  },
};

async function _handle(ctx, action, channel, guildId, isPrefix) {
  const reply = (embed) => isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed], flags: 64 });

  const guild = await GuildModel.findOneAndUpdate(
    { guildId },
    {},
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  if (action === 'list') {
    const ids = guild.msgCountChannelIds ?? [];
    if (!ids.length) return reply(Embed.info('Message Count Channels', `${E.info}  No specific channels set — messages are counted **everywhere**.`));
    return reply(Embed.info('Message Count Channels', `${E.messages}  Messages counted in:\n${ids.map(id => `<#${id}>`).join('\n')}`));
  }

  if (action === 'clear') {
    await GuildModel.updateOne({ guildId }, { $set: { msgCountChannelIds: [] } });
    return reply(Embed.success('Cleared', `${E.success}  Message count whitelist cleared — messages now counted **everywhere**.`));
  }

  if (!channel)
    return reply(Embed.warn('Missing Channel', `${E.warn}  Provide a channel for \`${action}\`.`));

  if (action === 'add') {
    if (guild.msgCountChannelIds?.includes(channel.id))
      return reply(Embed.warn('Already Added', `${E.warn}  ${channel} is already in the message count whitelist.`));
    await GuildModel.updateOne({ guildId }, { $push: { msgCountChannelIds: channel.id } });
    return reply(Embed.success('Channel Added', `${E.success}  ${channel} added to the message count whitelist.\n${E.info}  Messages in this channel now count toward members' message count.`));
  }

  if (action === 'remove') {
    if (!guild.msgCountChannelIds?.includes(channel.id))
      return reply(Embed.warn('Not Found', `${E.warn}  ${channel} is not in the message count whitelist.`));
    await GuildModel.updateOne({ guildId }, { $pull: { msgCountChannelIds: channel.id } });
    return reply(Embed.success('Channel Removed', `${E.success}  ${channel} removed from the message count whitelist.`));
  }
}
