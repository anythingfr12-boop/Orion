'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const Guild = require('../../models/Guild');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;
module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder().setName('setxpmultiplier').setDescription(`Set XP multiplier for a role`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
    .addNumberOption(o => o.setName('multiplier').setDescription('e.g. 1.5 = 1.5x XP').setRequired(true).setMinValue(0.1).setMaxValue(10)),
  async execute(interaction) {
    const role = interaction.options.getRole('role');
    const mult = interaction.options.getNumber('multiplier');
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { $pull: { xpMultipliers: { roleId: role.id } } }, { upsert: true });
    await Guild.findOneAndUpdate({ guildId: interaction.guildId }, { $push: { xpMultipliers: { roleId: role.id, multiplier: mult } } });
    await interaction.reply({ embeds: [Embed.success('XP Multiplier Set', `${E.xp} <@&${role.id}> earns **${mult}x** XP.`)], flags: MessageFlags.Ephemeral });
  },
  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    const role = message.mentions.roles.first();
    const mult = parseFloat(args[1]);
    if (!role || isNaN(mult)) return message.reply({ embeds: [Embed.error('Usage', '`setxpmultiplier @role <multiplier>`')] });
    await Guild.findOneAndUpdate({ guildId: message.guildId }, { $pull: { xpMultipliers: { roleId: role.id } } }, { upsert: true });
    await Guild.findOneAndUpdate({ guildId: message.guildId }, { $push: { xpMultipliers: { roleId: role.id, multiplier: mult } } });
    await message.reply({ embeds: [Embed.success('XP Multiplier Set', `${E.xp} <@&${role.id}> → **${mult}x** XP.`)] });
  },
};
