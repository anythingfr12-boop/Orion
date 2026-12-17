// commands/messages/msgchannel.js  —  Choose which channels the minimum 3-word counter runs in
'use strict';
const { SlashCommandBuilder, ChannelType, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Guild = require('../../models/Guild');
const { invalidateChannels } = require('../../utils/msgCounter');
const { isAdminOrHigher } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

const USAGE = '!msgchannel <add|remove|list|clear> [#channel]';

async function run(guildId, action, ch) {
  if (action === 'add') {
    await Guild.findOneAndUpdate({ guildId }, { $addToSet: { msgChannelIds: ch.id } }, { upsert: true });
  } else if (action === 'remove') {
    await Guild.findOneAndUpdate({ guildId }, { $pull: { msgChannelIds: ch.id } }, { upsert: true });
  } else if (action === 'clear') {
    await Guild.findOneAndUpdate({ guildId }, { $set: { msgChannelIds: [] } }, { upsert: true });
  }
  invalidateChannels(guildId);
}

async function listEmbed(guildId) {
  const g   = await Guild.findOne({ guildId }, 'msgChannelIds').lean();
  const ids = g?.msgChannelIds ?? [];
  return ids.length
    ? Embed.info('Message Counter Channels', ids.map(id => `${E.channel}  <#${id}>`).join('\n'))
    : Embed.info('Message Counter Channels', 'No channels set yet. Add one with `/msgchannel add`.');
}

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('msgchannel')
    .setDescription('Set the channels where messages with at least 3 words are counted')
    .addSubcommand(s => s.setName('add').setDescription('Start counting in a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand(s => s.setName('remove').setDescription('Stop counting in a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand(s => s.setName('list').setDescription('Show counted channels'))
    .addSubcommand(s => s.setName('clear').setDescription('Stop counting everywhere')),

  async execute(interaction) {
    if (!await isAdminOrHigher(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });

    const sub = interaction.options.getSubcommand();
    if (sub === 'list') return interaction.reply({ embeds: [await listEmbed(interaction.guildId)] });

    const ch = interaction.options.getChannel('channel');
    await run(interaction.guildId, sub, ch);
    const text = sub === 'add'    ? `${E.channel}  Now counting messages with at least 3 words in ${ch}.`
               : sub === 'remove' ? `${E.channel}  No longer counting in ${ch}.`
               :                    `${E.channel}  Counting turned off in all channels.`;
    await tempReply(interaction, { embeds: [Embed.success('Message Counter Updated', text)] });
  },

  async executePrefix(message, args) {
    if (!await isAdminOrHigher(message.member, message.guildId))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });

    const sub = args[0]?.toLowerCase();
    if (!['add', 'remove', 'list', 'clear'].includes(sub))
      return message.reply({ embeds: [Embed.missingArgs('msgchannel', USAGE)] });

    if (sub === 'list')  return message.reply({ embeds: [await listEmbed(message.guildId)] });
    if (sub === 'clear') {
      await run(message.guildId, 'clear');
      return tempReply(message, { embeds: [Embed.success('Message Counter Updated', `${E.channel}  Counting turned off in all channels.`)] });
    }

    const id = args[1]?.replace(/\D/g, '');
    const ch = message.mentions.channels.first() ?? (id ? message.guild.channels.cache.get(id) : null);
    if (!ch || !ch.isTextBased() || ch.isThread() || ch.isVoiceBased())
      return message.reply({ embeds: [Embed.missingArgs('msgchannel', USAGE)] });

    await run(message.guildId, sub, ch);
    const text = sub === 'add' ? `${E.channel}  Now counting messages with at least 3 words in ${ch}.`
                               : `${E.channel}  No longer counting in ${ch}.`;
    await tempReply(message, { embeds: [Embed.success('Message Counter Updated', text)] });
  },
};
