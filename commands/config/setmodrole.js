'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const Guild = require('../../models/Guild');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;
module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder().setName('setmodrole').setDescription(`Set the moderator role`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addRoleOption(o => o.setName('role').setDescription('Mod role').setRequired(true)),
  async execute(interaction) {
    const role = interaction.options.getRole('role');
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { $set: { modRoleId: role.id } }, { upsert: true });
    await interaction.reply({ embeds: [Embed.success('Mod Role Set', `${E.shield} Mod role: <@&${role.id}>`)], flags: MessageFlags.Ephemeral });
  },
  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    const role = message.mentions.roles.first();
    if (!role) return message.reply({ embeds: [Embed.error('Missing', 'Mention a role.')] });
    await Guild.findOneAndUpdate({ guildId: message.guildId }, { $set: { modRoleId: role.id } }, { upsert: true });
    await message.reply({ embeds: [Embed.success('Mod Role Set', `${E.shield} Mod role: <@&${role.id}>`)] });
  },
};
