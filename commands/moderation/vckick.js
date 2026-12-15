// commands/moderation/vckick.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases: ['voicekick', 'vk', 'disconnectuser'],

  data: new SlashCommandBuilder()
    .setName('vckick')
    .setDescription(`Kick a member from their current voice channel`)
    .addUserOption(o => o.setName('user').setDescription('Member to kick from voice').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),

  async execute(interaction) {
    if (!await can(interaction.member, 'vckick'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';

    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'Member not found.')], flags: MessageFlags.Ephemeral });
    if (!target.voice.channelId) return interaction.reply({ embeds: [Embed.warn('Not in Voice', `${E.warn}  **${target.user.tag}** is not in a voice channel.`)], flags: MessageFlags.Ephemeral });

    const channelName = target.voice.channel?.name ?? 'Unknown';
    await target.voice.disconnect(reason);

    await interaction.reply({
      embeds: [Embed.success('Voice Kicked',
        `${E.mute}  **${target.user.tag}** was disconnected from **${channelName}**.\n${E.info}  Reason: ${reason}`,
      )],
    });

    await modLog.sendLog(interaction.guild, Embed.raw(cfg.COLORS.MOD)
      .setTitle(`${E.mute}  Voice Kick  —  ${target.user.tag}`)
      .addFields(
        { name: `${E.user}  Member`,     value: `<@${target.id}>`, inline: true },
        { name: `${E.mod}  Moderator`,   value: `<@${interaction.user.id}>`, inline: true },
        { name: `${E.channel}  Channel`, value: `\`${channelName}\``, inline: true },
        { name: `${E.info}  Reason`,     value: `\`\`\`${reason}\`\`\``, inline: false },
      ).setTimestamp()
    );
  },

  async executePrefix(message, args) {
    if (!await can(message.member, 'vckick'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`vckick <@user> [reason]\``)] });
    if (!target.voice.channelId) return message.reply({ embeds: [Embed.warn('Not in Voice', `${E.warn}  **${target.user.tag}** is not in a voice channel.`)] });

    const reason      = args.slice(1).join(' ') || 'No reason provided';
    const channelName = target.voice.channel?.name ?? 'Unknown';
    await target.voice.disconnect(reason);

    await message.reply({
      embeds: [Embed.success('Voice Kicked', `${E.mute}  **${target.user.tag}** disconnected from **${channelName}**.\n${E.info}  ${reason}`)],
    });
  },
};
