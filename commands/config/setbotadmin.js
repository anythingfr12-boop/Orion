// commands/config/setbotadmin.js  —  Bot owner only: manage bot admins
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed     = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const BotConfig = require('../../models/BotConfig');
const { isBotOwner } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setbotadmin')
    .setDescription('[BOT OWNER] Manage bot-level admins')
    .addSubcommand(s => s.setName('add').setDescription('Add a bot admin').addUserOption(o => o.setName('user').setDescription('User to add').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a bot admin').addUserOption(o => o.setName('user').setDescription('User to remove').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List all bot admins')),

  async execute(interaction) {
    if (!await isBotOwner(interaction.user.id))
      return interaction.reply({ embeds: [Embed.noPermission('Bot Owner')], flags: MessageFlags.Ephemeral });

    const sub = interaction.options.getSubcommand();

    if (sub === 'add') {
      const user = interaction.options.getUser('user');
      await BotConfig.findOneAndUpdate({ key: 'global' }, { $addToSet: { botAdmins: user.id } }, { upsert: true });
      return tempReply(interaction, { embeds: [Embed.success('Bot Admin Added', `${E.owner}  <@${user.id}> is now a **Bot Admin** across all servers.`)], flags: MessageFlags.Ephemeral });
    }
    if (sub === 'remove') {
      const user = interaction.options.getUser('user');
      await BotConfig.findOneAndUpdate({ key: 'global' }, { $pull: { botAdmins: user.id } }, { upsert: true });
      return tempReply(interaction, { embeds: [Embed.success('Bot Admin Removed', `${E.delete}  <@${user.id}> removed from Bot Admins.`)], flags: MessageFlags.Ephemeral });
    }
    if (sub === 'list') {
      const bc   = await BotConfig.findOne({ key: 'global' }, 'botAdmins').lean();
      const list = (bc?.botAdmins ?? []).map(id => `<@${id}>`).join('\n') || 'None';
      return interaction.reply({ embeds: [Embed.info('Bot Admins', `${E.owner}  **Bot Owner:** <@${process.env.BOT_OWNER_ID}>\n\n${E.shield}  **Bot Admins:**\n${list}`)], flags: MessageFlags.Ephemeral });
    }
  },

  async executePrefix(message, args) {
    if (!await isBotOwner(message.author.id))
      return message.reply({ embeds: [Embed.noPermission('Bot Owner')] });

    const sub  = args[0]?.toLowerCase();
    const user = message.mentions.users.first();

    if (sub === 'add' && user) {
      await BotConfig.findOneAndUpdate({ key: 'global' }, { $addToSet: { botAdmins: user.id } }, { upsert: true });
      return tempReply(message, { embeds: [Embed.success('Bot Admin Added', `${E.owner}  <@${user.id}> is now a Bot Admin.`)] });
    }
    if (sub === 'remove' && user) {
      await BotConfig.findOneAndUpdate({ key: 'global' }, { $pull: { botAdmins: user.id } }, { upsert: true });
      return tempReply(message, { embeds: [Embed.success('Bot Admin Removed', `${E.delete}  <@${user.id}> removed.`)] });
    }
    if (sub === 'list') {
      const bc   = await BotConfig.findOne({ key: 'global' }, 'botAdmins').lean();
      const list = (bc?.botAdmins ?? []).map(id => `<@${id}>`).join('\n') || 'None';
      return message.reply({ embeds: [Embed.info('Bot Admins', list)] });
    }
    return message.reply({ embeds: [Embed.missingArgs('setbotadmin', '!setbotadmin <add|remove|list> [@user]')] });
  },
};
