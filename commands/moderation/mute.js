// commands/moderation/mute.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const { sendModDM } = require('../../utils/modDm');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const Guild  = require('../../models/Guild');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const ms  = require('ms');
const E   = cfg.EMOJIS;

async function getMuteRole(guild, guildData) {
  if (guildData?.muteRoleId) {
    const r = guild.roles.cache.get(guildData.muteRoleId);
    if (r) return r;
  }
  const muteRole = await guild.roles.create({ name: cfg.MUTE_ROLE_NAME, permissions: [], reason: 'Auto-created mute role' });
  await Promise.all(
    guild.channels.cache.filter(c => c.isTextBased())
      .map(c => c.permissionOverwrites.create(muteRole, { SendMessages: false, AddReactions: false }).catch(() => {}))
  );
  await Guild.updateOne({ guildId: guild.id }, { muteRoleId: muteRole.id }, { upsert: true });
  return muteRole;
}

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases:  ['m'],
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription(`Mute a member`)
    .addUserOption(o => o.setName('user').setDescription('Member to mute').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration e.g. 10m 1h 1d').setRequired(false)),

  async execute(interaction) {
    await interaction.deferReply();
    const isMod = await can(interaction.member, 'mute');
    if (!isMod) return interaction.editReply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    const durStr = interaction.options.getString('duration');
    const durMs  = durStr ? ms(durStr) : null;
    if (!target) return interaction.editReply({ embeds: [Embed.error('Not Found', 'Member not found.')] });
    if (durStr && (!durMs || durMs < 1000))
      return interaction.editReply({ embeds: [Embed.warn('Invalid Duration', 'Use something like `10m`, `2h` or `1d`.')] });
    const guildData = await Guild.findOne({ guildId: interaction.guildId }).lean();
    const muteRole  = await getMuteRole(interaction.guild, guildData);
    if (target.roles.cache.has(muteRole.id))
      return interaction.editReply({ embeds: [Embed.warn('Already Muted', `**${target.user.tag}** is already muted.`)] });
    await target.roles.add(muteRole, `${interaction.user.tag}: ${reason}`);
    // Persisted so the expiry survives restarts (handled by schedulers/expiry.js)
    await Warning.create({ guildId: interaction.guildId, userId: target.id, moderatorId: interaction.user.id, reason, type: 'mute', expiresAt: durMs ? new Date(Date.now() + durMs) : null, active: !!durMs });
    const extra = durStr ? `\n${E.clock} Duration: **${durStr}**` : '';
    await sendModDM(target, { embeds: [Embed.dmNotice('Mute', interaction.guild.name, interaction.user.tag, reason, E.mute)] }).catch(() => {});
    await interaction.editReply({ embeds: [Embed.warn('Muted', `${E.mute} **${target.user.tag}** has been muted.\n${E.info} ${reason}${extra}`)] });
    await modLog.sendLog(interaction.guild, Embed.mod('Mute', target.user, interaction.user, reason,
      durStr ? [{ name: `${E.clock} Duration`, value: durStr, inline: true }] : []));
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'mute');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    const reason = args.slice(1).join(' ') || 'No reason provided';
    if (!target) return message.reply({ embeds: [Embed.error('Not Found', 'Member not found.')] });
    const guildData = await Guild.findOne({ guildId: message.guildId }).lean();
    const muteRole  = await getMuteRole(message.guild, guildData);
    await target.roles.add(muteRole, `${message.author.tag}: ${reason}`);
    await sendModDM(target, { embeds: [Embed.dmNotice('Mute', message.guild.name, message.author.tag, reason, E.mute)] }).catch(() => {});
    await message.reply({ embeds: [Embed.warn('Muted', `${E.mute} **${target.user.tag}** muted.\n${E.info} ${reason}`)] });
    await modLog.sendLog(message.guild, Embed.mod('Mute', target.user, message.author, reason));
  },
};
