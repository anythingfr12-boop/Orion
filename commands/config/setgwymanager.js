// commands/config/setgwymanager.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Guild = require('../../models/Guild');
const { isAdminOrHigher } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setgwymanager')
    .setDescription('Set the Giveaway Manager role (can start/end/reroll giveaways)')
    .addRoleOption(o => o.setName('role').setDescription('Giveaway manager role').setRequired(true)),

  async execute(interaction) {
    if (!await isAdminOrHigher(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });
    const role = interaction.options.getRole('role');
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { gwyManagerRoleId: role.id }, { upsert: true });
    await tempReply(interaction, { embeds: [Embed.success('Giveaway Manager Set', `${E.config}  Members with <@&${role.id}> can now manage giveaways.`)] });
  },

  async executePrefix(message, args) {
    if (!await isAdminOrHigher(message.member, message.guildId))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });
    const role = message.mentions.roles.first();
    if (!role) return message.reply({ embeds: [Embed.missingArgs('setgwymanager', '!setgwymanager @role')] });
    await Guild.findOneAndUpdate({ guildId: message.guildId }, { gwyManagerRoleId: role.id }, { upsert: true });
    await tempReply(message, { embeds: [Embed.success('Giveaway Manager Set', `${E.config}  <@&${role.id}> can now manage giveaways.`)] });
  },
};
