// commands/moderation/tempban.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const { sendModDM } = require('../../utils/modDm');
const Embed   = require('../../utils/embedBuilder');
const modLog  = require('../../utils/modLog');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;
const ms  = require('ms');

// ── Parse duration string → ms ─────────────────────────────────────────────
function parseDuration(str) {
  try { return ms(str); } catch { return null; }
}

// Expiry is handled by schedulers/expiry.js (DB-backed, survives restarts, no 24.8-day timer cap)
async function scheduleUnban() { /* kept for backwards compatibility */ }

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases: ['tban', 'tb'],

  data: new SlashCommandBuilder()
    .setName('tempban')
    .setDescription(`Temporarily ban a member for a set duration`)
    .addUserOption(o => o.setName('user').setDescription('Member to temp-ban').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration e.g. 1h, 30m, 2d, 1w').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for temp ban').setRequired(true)),

  async execute(interaction, client) {
    if (!await can(interaction.member, 'tempban'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target   = interaction.options.getMember('user');
    const durStr   = interaction.options.getString('duration');
    const reason   = interaction.options.getString('reason');
    const durMs    = parseDuration(durStr);

    if (!target)       return interaction.reply({ embeds: [Embed.error('Not Found', 'That user is not in this server.')], flags: MessageFlags.Ephemeral });
    if (!target.bannable) return interaction.reply({ embeds: [Embed.error('Cannot Ban', 'I cannot ban this user.')], flags: MessageFlags.Ephemeral });
    if (target.id === interaction.user.id) return interaction.reply({ embeds: [Embed.error('Invalid', 'You cannot ban yourself.')], flags: MessageFlags.Ephemeral });
    if (!durMs || durMs < 60_000) return interaction.reply({ embeds: [Embed.warn('Invalid Duration', `${E.warn}  Minimum duration is **1 minute**. Examples: \`10m\`, \`2h\`, \`1d\`, \`1w\``)], flags: MessageFlags.Ephemeral });
    if (durMs > 365 * 86_400_000) return interaction.reply({ embeds: [Embed.warn('Invalid Duration', `${E.warn}  Maximum temp ban duration is **1 year**.`)], flags: MessageFlags.Ephemeral });

    const expiresAt = new Date(Date.now() + durMs);
    await interaction.deferReply();

    const warning = await Warning.create({
      guildId:    interaction.guildId,
      userId:     target.id,
      moderatorId: interaction.user.id,
      reason,
      type:       'tempban',
      expiresAt,
    });

    await sendModDM(target, { embeds: [Embed.dmNotice('Temp Ban', interaction.guild.name, interaction.user.tag, `${reason}\n**Expires:** <t:${Math.floor(expiresAt / 1000)}:R>`, E.ban)] }).catch(() => {});
    await target.ban({ reason: `[TEMPBAN] ${interaction.user.tag}: ${reason}` });

    await scheduleUnban(client, interaction.guild, target.id, expiresAt, warning._id);

    await interaction.editReply({
      embeds: [Embed.warn('Member Temp Banned',
        `${E.ban}  **${target.user.tag}** has been temp-banned.\n` +
        `${E.clock}  Duration: **${ms(durMs, { long: true })}**\n` +
        `${E.info}  Expires: <t:${Math.floor(expiresAt / 1000)}:F> (<t:${Math.floor(expiresAt / 1000)}:R>)\n` +
        `${E.warn}  Reason: ${reason}`,
      )],
    });

    await modLog.sendLog(interaction.guild, Embed.mod('Temp Ban', target.user, interaction.user, reason, [
      { name: `${E.clock}  Duration`,  value: `**${ms(durMs, { long: true })}**`, inline: true },
      { name: `${E.info}  Expires`,    value: `<t:${Math.floor(expiresAt / 1000)}:F>`, inline: true },
    ]));
  },

  async executePrefix(message, args, client) {
    if (!await can(message.member, 'tempban'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target)          return message.reply({ embeds: [Embed.error('Not Found', 'Mention a valid member.')] });
    if (!target.bannable) return message.reply({ embeds: [Embed.error('Cannot Ban', 'I cannot ban this user.')] });

    const durStr = args[1];
    const durMs  = durStr ? parseDuration(durStr) : null;
    const reason = args.slice(2).join(' ') || 'No reason provided';

    if (!durMs || durMs < 60_000)
      return message.reply({ embeds: [Embed.warn('Invalid Duration', `${E.warn}  Usage: \`tempban <@user> <duration> [reason]\`\nExamples: \`tempban @user 2h Spamming\``)] });

    const expiresAt = new Date(Date.now() + durMs);
    const warning = await Warning.create({
      guildId: message.guildId,
      userId:  target.id,
      moderatorId: message.author.id,
      reason, type: 'tempban', expiresAt,
    });

    await sendModDM(target, { embeds: [Embed.dmNotice('Temp Ban', message.guild.name, message.author.tag, `${reason}\nExpires: <t:${Math.floor(expiresAt / 1000)}:R>`, E.ban)] }).catch(() => {});
    await target.ban({ reason: `[TEMPBAN] ${message.author.tag}: ${reason}` });
    await scheduleUnban(client, message.guild, target.id, expiresAt, warning._id);

    await message.reply({
      embeds: [Embed.warn('Member Temp Banned',
        `${E.ban}  **${target.user.tag}** temp-banned for **${ms(durMs, { long: true })}**.\n` +
        `${E.info}  Expires: <t:${Math.floor(expiresAt / 1000)}:R>\n${E.warn}  ${reason}`,
      )],
    });
    await modLog.sendLog(message.guild, Embed.mod('Temp Ban', target.user, message.author, reason, [
      { name: `${E.clock}  Duration`, value: `**${ms(durMs, { long: true })}**`, inline: true },
    ]));
  },

  // Called on bot ready to re-schedule persistent temp bans
  scheduleUnban,
};
