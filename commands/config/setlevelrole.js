'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed      = require('../../utils/embedBuilder');
const GuildModel = require('../../models/Guild');
const cfg        = require('../../config/config');
const E          = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setlevelrole')
    .setDescription('Set, remove, or list roles awarded at specific levels.')
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addSubcommand(s =>
      s.setName('set')
        .setDescription('Award a role when a member reaches a level.')
        .addIntegerOption(o => o.setName('level').setDescription('Level number').setMinValue(1).setRequired(true))
        .addRoleOption(o => o.setName('role').setDescription('Role to award').setRequired(true)),
    )
    .addSubcommand(s =>
      s.setName('remove')
        .setDescription('Remove the role reward for a level.')
        .addIntegerOption(o => o.setName('level').setDescription('Level number to remove').setMinValue(1).setRequired(true)),
    )
    .addSubcommand(s =>
      s.setName('list')
        .setDescription('List all configured level role rewards.'),
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const gData = await GuildModel.findOne({ guildId: interaction.guildId }, 'levelRoles').lean();
      const roles = gData?.levelRoles ?? [];
      if (!roles.length) {
        return interaction.reply({
          embeds: [Embed.info('No Level Roles', `${E.info}  No level roles configured yet.\nUse \`/setlevelrole set\` to add one.`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      const sorted = [...roles].sort((a, b) => a.level - b.level);
      return interaction.reply({
        embeds: [Embed.info('Level Role Rewards', sorted
          .map(r => `${E.reward}  **Level ${r.level}** → <@&${r.roleId}>`)
          .join('\n'),
        )],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'set') {
      const level = interaction.options.getInteger('level');
      const role  = interaction.options.getRole('role');

      await GuildModel.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $pull: { levelRoles: { level } } },
        { upsert: true },
      );
      await GuildModel.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $push: { levelRoles: { level, roleId: role.id } } },
      );

      return interaction.reply({
        embeds: [Embed.success('Level Role Set',
          `${E.reward}  Members who reach **Level ${level}** will automatically receive ${role}.`,
        )],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remove') {
      const level = interaction.options.getInteger('level');
      const result = await GuildModel.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $pull: { levelRoles: { level } } },
        { new: true },
      );
      if (!result) {
        return interaction.reply({
          embeds: [Embed.warn('Not Found', `${E.info}  No level role configured for **Level ${level}**.`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        embeds: [Embed.success('Level Role Removed', `${E.reward}  Role reward for **Level ${level}** removed.`)],
        flags: MessageFlags.Ephemeral,
      });
    }
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });

    const sub = args[0]?.toLowerCase();

    if (sub === 'list') {
      const gData = await GuildModel.findOne({ guildId: message.guildId }, 'levelRoles').lean();
      const roles = gData?.levelRoles ?? [];
      if (!roles.length)
        return message.reply({ embeds: [Embed.info('No Level Roles', `${E.info}  None configured yet.`)] });
      const sorted = [...roles].sort((a, b) => a.level - b.level);
      return message.reply({
        embeds: [Embed.info('Level Role Rewards',
          sorted.map(r => `${E.reward}  **Level ${r.level}** → <@&${r.roleId}>`).join('\n'),
        )],
      });
    }

    if (sub === 'set') {
      const level = parseInt(args[1]);
      const role  = message.mentions.roles.first();
      if (!level || level < 1 || !role)
        return message.reply({ embeds: [Embed.missingArgs('setlevelrole', '!setlevelrole set <level> <@role>')] });

      await GuildModel.findOneAndUpdate({ guildId: message.guildId }, { $pull: { levelRoles: { level } } }, { upsert: true });
      await GuildModel.findOneAndUpdate({ guildId: message.guildId }, { $push: { levelRoles: { level, roleId: role.id } } });
      return message.reply({ embeds: [Embed.success('Level Role Set', `${E.reward}  Level ${level} → ${role}`)] });
    }

    if (sub === 'remove') {
      const level = parseInt(args[1]);
      if (!level || level < 1)
        return message.reply({ embeds: [Embed.missingArgs('setlevelrole', '!setlevelrole remove <level>')] });

      await GuildModel.findOneAndUpdate({ guildId: message.guildId }, { $pull: { levelRoles: { level } } });
      return message.reply({ embeds: [Embed.success('Removed', `${E.reward}  Level role for Level ${level} removed.`)] });
    }

    return message.reply({
      embeds: [Embed.missingArgs('setlevelrole', '!setlevelrole <set|remove|list> [level] [@role]')],
    });
  },
};
