// commands/config/setgwyblacklist.js  —  Server-wide giveaway blacklist role
// Anyone holding this role is denied from entering EVERY giveaway / drop.
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Guild = require('../../models/Guild');
const { isAdminOrHigher } = require('../../utils/permissions');
const { resolveRole } = require('../../utils/roleResolve');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  aliases:  ['gwyblacklist', 'gblacklist'],
  data: new SlashCommandBuilder()
    .setName('setgwyblacklist')
    .setDescription('Set a role that can never enter any giveaway (server-wide)')
    .addRoleOption(o => o.setName('role').setDescription('Blacklisted role'))
    .addStringOption(o => o.setName('role_id').setDescription('…or the role ID'))
    .addBooleanOption(o => o.setName('clear').setDescription('Remove the current blacklist role')),

  async execute(interaction) {
    if (!await isAdminOrHigher(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });
    const guildId = interaction.guildId;

    if (interaction.options.getBoolean('clear')) {
      await Guild.findOneAndUpdate({ guildId }, { gwyBlacklistRoleId: null }, { upsert: true });
      return tempReply(interaction, { embeds: [Embed.success('Blacklist Cleared', `${E.delete}  No server-wide giveaway blacklist role is set.`)] });
    }

    const role = interaction.options.getRole('role')
      ?? await resolveRole(interaction.guild, interaction.options.getString('role_id'));
    if (!role) {
      const g = await Guild.findOne({ guildId }, 'gwyBlacklistRoleId').lean();
      return interaction.reply({ embeds: [Embed.info('Giveaway Blacklist',
        g?.gwyBlacklistRoleId ? `${E.shield}  Current: <@&${g.gwyBlacklistRoleId}>\nPick a \`role\` / \`role_id\` to change it, or \`clear:true\` to remove.`
                              : 'None set. Pick a `role` or `role_id`.')], flags: MessageFlags.Ephemeral });
    }
    await Guild.findOneAndUpdate({ guildId }, { gwyBlacklistRoleId: role.id }, { upsert: true });
    return tempReply(interaction, { embeds: [Embed.success('Blacklist Role Set',
      `${E.shield}  Members with <@&${role.id}> are now **denied from entering every giveaway and drop**.`)] });
  },

  async executePrefix(message, args) {
    if (!await isAdminOrHigher(message.member, message.guildId))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });
    const guildId = message.guildId;
    const first = args[0]?.toLowerCase();

    if (!first) {
      const g = await Guild.findOne({ guildId }, 'gwyBlacklistRoleId').lean();
      return message.reply({ embeds: [Embed.info('Giveaway Blacklist',
        (g?.gwyBlacklistRoleId ? `Current: <@&${g.gwyBlacklistRoleId}>\n` : 'None set.\n') + 'Usage: `!setgwyblacklist <@role | roleID | none>`')] });
    }
    if (['none', 'clear', 'remove', 'off'].includes(first)) {
      await Guild.findOneAndUpdate({ guildId }, { gwyBlacklistRoleId: null }, { upsert: true });
      return tempReply(message, { embeds: [Embed.success('Blacklist Cleared', 'No server-wide blacklist role is set.')] });
    }
    const role = await resolveRole(message.guild, args[0], message.mentions);
    if (!role) return message.reply({ embeds: [Embed.error('Role Not Found', `No role matches \`${args[0]}\`.`)] });
    await Guild.findOneAndUpdate({ guildId }, { gwyBlacklistRoleId: role.id }, { upsert: true });
    return tempReply(message, { embeds: [Embed.success('Blacklist Role Set', `${E.shield}  <@&${role.id}> is denied from every giveaway.`)] });
  },
};
