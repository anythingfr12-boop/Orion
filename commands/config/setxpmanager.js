// commands/config/setxpmanager.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed      = require('../../utils/embedBuilder');
const GuildModel = require('../../models/Guild');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  aliases: ['setxprole', 'xpmanager'],

  data: new SlashCommandBuilder()
    .setName('setxpmanager')
    .setDescription(`Set (or clear) the XP Manager role — can add/remove/reset XP`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addRoleOption(o => o.setName('role').setDescription('XP Manager role (omit to clear)').setRequired(false)),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  Administrator only.`)], flags: MessageFlags.Ephemeral });

    const role = interaction.options.getRole('role');
    await GuildModel.findOneAndUpdate(
      { guildId: interaction.guildId },
      { $set: { xpManagerRoleId: role?.id ?? null } },
      { upsert: true },
    );

    if (role) {
      return interaction.reply({
        embeds: [Embed.success('XP Manager Role Set', `${E.xp}  ${role} is now the **XP Manager** role.\n${E.info}  Members with this role can use \`addxp\`, \`removexp\`, \`resetxp\`, and \`resetusermsg\`.`)],
      });
    }
    return interaction.reply({
      embeds: [Embed.success('XP Manager Role Cleared', `${E.xp}  XP Manager role has been cleared.\n${E.info}  Only **Mod** role and **Administrators** can now manage XP.`)],
    });
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  Administrator only.`)] });

    const role = message.mentions.roles.first() ??
      (args[0] ? message.guild.roles.cache.get(args[0]) : null);

    await GuildModel.findOneAndUpdate(
      { guildId: message.guildId },
      { $set: { xpManagerRoleId: role?.id ?? null } },
      { upsert: true },
    );

    if (role) {
      return message.reply({
        embeds: [Embed.success('XP Manager Role Set', `${E.xp}  ${role} is now the **XP Manager** role.\n${E.info}  Members with this role can use \`addxp\`, \`removexp\`, \`resetxp\`, and \`resetusermsg\`.`)],
      });
    }
    return message.reply({
      embeds: [Embed.success('XP Manager Role Cleared', `${E.xp}  XP Manager role cleared.`)],
    });
  },
};
