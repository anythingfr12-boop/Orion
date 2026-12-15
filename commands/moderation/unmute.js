// commands/moderation/unmute.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const Guild  = require('../../models/Guild');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription(`Unmute a muted member`)
    .addUserOption(o => o.setName('user').setDescription('Member to unmute').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'unmute');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';
    const gData  = await Guild.findOne({ guildId: interaction.guildId }, 'muteRoleId').lean();
    const muteRole = gData?.muteRoleId
      ? interaction.guild.roles.cache.get(gData.muteRoleId)
      : interaction.guild.roles.cache.find(r => r.name === cfg.MUTE_ROLE_NAME);
    if (!muteRole || !target?.roles.cache.has(muteRole.id))
      return interaction.reply({ embeds: [Embed.warn('Not Muted', `**${target?.user.tag}** is not muted.`)], flags: MessageFlags.Ephemeral });
    await target.roles.remove(muteRole, `${interaction.user.tag}: ${reason}`);
    await Warning.updateMany({ guildId: interaction.guildId, userId: target.id, type: 'mute', active: true }, { $set: { active: false } });
    await interaction.reply({ embeds: [Embed.success('Unmuted', `${E.unmute} **${target.user.tag}** has been unmuted.\n${E.info} ${reason}`)] });
    await modLog.sendLog(interaction.guild, Embed.mod('Unmute', target.user, interaction.user, reason));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'unmute');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const target = message.mentions.members.first();
    const reason = args.slice(1).join(' ') || 'No reason';
    const gData  = await Guild.findOne({ guildId: message.guildId }, 'muteRoleId').lean();
    const muteRole = gData?.muteRoleId
      ? message.guild.roles.cache.get(gData.muteRoleId)
      : message.guild.roles.cache.find(r => r.name === cfg.MUTE_ROLE_NAME);
    if (!muteRole || !target?.roles.cache.has(muteRole.id))
      return message.reply({ embeds: [Embed.warn('Not Muted', 'That member is not muted.')] });
    await target.roles.remove(muteRole, `${message.author.tag}: ${reason}`);
    await message.reply({ embeds: [Embed.success('Unmuted', `${E.unmute} **${target.user.tag}** unmuted.`)] });
    await modLog.sendLog(message.guild, Embed.mod('Unmute', target.user, message.author, reason));
  },
};
