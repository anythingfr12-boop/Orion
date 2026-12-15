// commands/moderation/modnick.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases: ['nickname', 'nick', 'forcenick'],

  data: new SlashCommandBuilder()
    .setName('modnick')
    .setDescription(`Force-change or clear a member's nickname`)
    .addUserOption(o => o.setName('user').setDescription('Member to rename').setRequired(true))
    .addStringOption(o => o.setName('nickname').setDescription('New nickname (leave blank to clear)').setRequired(false).setMaxLength(32)),

  async execute(interaction) {
    if (!await can(interaction.member, 'modnick'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target   = interaction.options.getMember('user');
    const newNick  = interaction.options.getString('nickname') ?? null;

    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'Member not found.')], flags: MessageFlags.Ephemeral });
    if (!target.manageable) return interaction.reply({ embeds: [Embed.error('Cannot Edit', 'I cannot manage this member\'s nickname (role hierarchy).')], flags: MessageFlags.Ephemeral });

    const oldNick = target.nickname ?? target.user.username;
    await target.setNickname(newNick, `Mod nick by ${interaction.user.tag}`);

    const desc = newNick
      ? `${E.pencil}  **${target.user.tag}**'s nickname changed.\n${E.info}  **Before:** \`${oldNick}\`\n${E.success}  **After:** \`${newNick}\``
      : `${E.pencil}  Nickname cleared for **${target.user.tag}**.\n${E.info}  **Before:** \`${oldNick}\``;

    await interaction.reply({ embeds: [Embed.success('Nickname Updated', desc)] });
    await modLog.sendLog(interaction.guild, Embed.raw(cfg.COLORS.MOD)
      .setTitle(`${E.pencil}  Nickname Changed`)
      .addFields(
        { name: `${E.user}  Member`,    value: `<@${target.id}>`, inline: true },
        { name: `${E.mod}  Changed by`, value: `<@${interaction.user.id}>`, inline: true },
        { name: `${E.warn}  Before`,    value: `\`${oldNick}\``, inline: true },
        { name: `${E.success}  After`,  value: `\`${newNick ?? '[cleared]'}\``, inline: true },
      ).setTimestamp()
    );
  },

  async executePrefix(message, args) {
    if (!await can(message.member, 'modnick'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const target  = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`modnick <@user> [new nickname]\``)] });
    if (!target.manageable) return message.reply({ embeds: [Embed.error('Cannot Edit', 'I cannot manage this member\'s nickname.')] });

    const newNick  = args.slice(1).join(' ').trim() || null;
    const oldNick  = target.nickname ?? target.user.username;
    await target.setNickname(newNick, `Mod nick by ${message.author.tag}`);

    await message.reply({
      embeds: [Embed.success('Nickname Updated',
        newNick
          ? `${E.pencil}  **${target.user.tag}**'s nickname: \`${oldNick}\` → \`${newNick}\``
          : `${E.pencil}  Nickname cleared for **${target.user.tag}**.`,
      )],
    });
  },
};
