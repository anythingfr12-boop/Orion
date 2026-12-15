// commands/giveaway/gcheck.js  —  Check participants, entries & requirement eligibility
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed        = require('../../utils/embedBuilder');
const Giveaway     = require('../../models/Giveaway');
const UserActivity = require('../../models/UserActivity');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const { uniqueCount } = require('../../utils/giveawayHelper');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

// ── Check if a member meets ALL giveaway requirements ────────────────────────
async function checkEligibility(gwy, member, guild) {
  const issues = [];

  // Account age
  if ((gwy.minAccountAge ?? 0) > 0) {
    const ageDays = (Date.now() - member.user.createdTimestamp) / 86_400_000;
    if (ageDays < gwy.minAccountAge)
      issues.push(`Account age: **${Math.floor(ageDays)}d** / **${gwy.minAccountAge}d** needed`);
  }

  // Server age
  if ((gwy.minServerAge ?? 0) > 0 && member.joinedTimestamp) {
    const srvDays = (Date.now() - member.joinedTimestamp) / 86_400_000;
    if (srvDays < gwy.minServerAge)
      issues.push(`Server age: **${Math.floor(srvDays)}d** / **${gwy.minServerAge}d** needed`);
  }

  // Message count — drops use their own fresh, drop-scoped counter (only
  // messages sent in the drop's channel since it started); regular
  // giveaways use the lifetime UserActivity count.
  let msgCount = null;
  if ((gwy.minMessages ?? 0) > 0) {
    if (gwy.dropGiveaway) {
      msgCount = gwy.dropMsgCounts?.get?.(member.id) ?? gwy.dropMsgCounts?.[member.id] ?? 0;
    } else {
      const channelId = gwy.minMsgChannelId ?? '*';
      msgCount = await UserActivity.getCount(guild.id, member.id, channelId);
    }
    if (msgCount < gwy.minMessages)
      issues.push(`Messages: **${msgCount}** / **${gwy.minMessages}** needed`);
  }

  // Mention requirement
  if (gwy.mentionRequired) {
    const ok = await UserActivity.hasMentioned(guild.id, member.id, gwy.mentionRequired);
    if (!ok) issues.push(`Has not mentioned <@${gwy.mentionRequired}>`);
  }

  // Role checks
  if (gwy.requiredRoleId && !member.roles.cache.has(gwy.requiredRoleId))
    issues.push(`Missing required role <@&${gwy.requiredRoleId}>`);
  if (gwy.blacklistRoleId && member.roles.cache.has(gwy.blacklistRoleId))
    issues.push(`Has blacklisted role <@&${gwy.blacklistRoleId}>`);
  const gdoc = await require('../../models/Guild').findOne({ guildId: guild.id }, 'gwyBlacklistRoleId').lean();
  if (gdoc?.gwyBlacklistRoleId && member.roles.cache.has(gdoc.gwyBlacklistRoleId))
    issues.push(`Has server-wide blacklist role <@&${gdoc.gwyBlacklistRoleId}>`);

  return { eligible: issues.length === 0, issues, msgCount };
}

const hasRequirements = (gwy) =>
  (gwy.minAccountAge ?? 0) > 0 || (gwy.minServerAge ?? 0) > 0 ||
  (gwy.minMessages ?? 0) > 0 || gwy.mentionRequired || gwy.requiredRoleId;

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  aliases: ['gparticipants', 'gp'],

  data: new SlashCommandBuilder()
    .setName('gcheck')
    .setDescription('Check participants, entries & requirement eligibility for a giveaway')
    .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true))
    .addUserOption(o => o.setName('user').setDescription('Check a specific user'))
    .addBooleanOption(o => o.setName('eligibility').setDescription('Show requirement eligibility for top participants (slower)')),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const msgId      = interaction.options.getString('message_id');
    const targetUser = interaction.options.getUser('user');
    const showElig   = interaction.options.getBoolean('eligibility') ?? false;

    const gwy = await Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId }).lean();
    if (!gwy) return interaction.editReply({ embeds: [Embed.error('Not Found', 'No giveaway with that message ID.')] });

    // ── Single user lookup ────────────────────────────────────────────────────
    if (targetUser) {
      const count  = gwy.entries.filter(id => id === targetUser.id).length;
      const total  = gwy.entries.length;
      const chance = total > 0 ? ((count / total) * 100).toFixed(2) : '0.00';

      let eligInfo = '';
      if (hasRequirements(gwy)) {
        try {
          const member = await interaction.guild.members.fetch(targetUser.id);
          const elig   = await checkEligibility(gwy, member, interaction.guild);
          if (elig.eligible) {
            eligInfo = `\n\n${E.elig_pass}  **Meets all requirements**`;
          } else {
            eligInfo = `\n\n${E.elig_fail}  **Requirement issues:**\n• ${elig.issues.join('\n• ')}`;
          }
          if (elig.msgCount !== null) {
            const where = gwy.minMsgChannelId ? `in <#${gwy.minMsgChannelId}>` : 'server-wide';
            eligInfo += `\n${E.messages}  Messages ${where}: **${elig.msgCount}**`;
          }
        } catch (_) { eligInfo = `\n\n${E.info}  Could not fetch member for eligibility check.`; }
      }

      return interaction.editReply({
        embeds: [Embed.info(`${E.giveaway}  Entries for ${targetUser.username}`,
          `**Prize:** ${gwy.prize}\n\n` +
          `${E.number}  Entries: **${count}**\n` +
          `${E.star}  Win chance: **${chance}%**\n` +
          `${E.members}  Total participants: **${uniqueCount(gwy.entries)}**\n` +
          `${E.sparkle}  Total entries: **${total}**` + eligInfo)],
      });
    }

    // ── All participants ──────────────────────────────────────────────────────
    const countMap = {};
    for (const uid of gwy.entries) countMap[uid] = (countMap[uid] || 0) + 1;
    const sorted = Object.entries(countMap).sort((a, b) => b[1] - a[1]);
    const top    = sorted.slice(0, 15);
    const total  = gwy.entries.length;
    const uniq   = uniqueCount(gwy.entries);
    const showReqCheck = showElig && hasRequirements(gwy);

    // Optionally fetch members for eligibility
    let memberMap = new Map();
    if (showReqCheck) {
      try {
        const ids = top.map(([uid]) => uid);
        const fetched = await interaction.guild.members.fetch({ user: ids });
        fetched.forEach(m => memberMap.set(m.id, m));
      } catch (_) {}
    }

    const lines = await Promise.all(top.map(async ([uid, cnt], i) => {
      const chance = total > 0 ? ((cnt / total) * 100).toFixed(1) : '0.0';
      let eligMark = '';
      if (showReqCheck) {
        const member = memberMap.get(uid);
        if (member) {
          const elig = await checkEligibility(gwy, member, interaction.guild);
          eligMark = elig.eligible ? `  ${E.elig_pass}` : `  ${E.elig_fail}`;
        }
      }
      return `\`${String(i + 1).padStart(2)}\`  <@${uid}>  ${E.star} **${cnt}** ${cnt === 1 ? 'entry' : 'entries'}  *(${chance}%)*${eligMark}`;
    }));

    // Build requirements summary
    const reqLines = [];
    if ((gwy.minAccountAge  ?? 0) > 0) reqLines.push(`${E.shield}  Account: **${gwy.minAccountAge}d+**`);
    if ((gwy.minServerAge   ?? 0) > 0) reqLines.push(`${E.join}  Server: **${gwy.minServerAge}d+**`);
    if ((gwy.minMessages    ?? 0) > 0) {
      const where = gwy.minMsgChannelId ? `in <#${gwy.minMsgChannelId}>` : 'server-wide';
      reqLines.push(`${E.messages}  **${gwy.minMessages}+** msgs ${where}`);
    }
    if (gwy.mentionRequired)  reqLines.push(`${E.star}  Must mention <@${gwy.mentionRequired}>`);
    if (gwy.requiredRoleId)   reqLines.push(`${E.role}  Role: <@&${gwy.requiredRoleId}>`);

    let desc = `${E.members}  **${uniq}** unique  •  ${E.sparkle}  **${total}** total entries`;
    if (reqLines.length) desc += `\n\n${E.requirements}  **Requirements:**\n${reqLines.join('  •  ')}`;
    if (showReqCheck)    desc += `\n${E.elig_pass} = eligible  •  ${E.elig_fail} = fails a requirement`;
    desc += `\n\n` + lines.join('\n');
    if (sorted.length > 15) desc += `\n\n${E.info}  Showing top 15 of **${sorted.length}** participants.`;

    await interaction.editReply({
      embeds: [Embed.info(`${E.giveaway}  ${gwy.prize} — Participants`, desc)],
    });
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });

    const msgId = args[0];
    if (!msgId) return message.reply({ embeds: [Embed.missingArgs('gcheck', '!gcheck <message_id> [@user]')] });

    const gwy = await Giveaway.findOne({ guildId: message.guildId, messageId: msgId }).lean();
    if (!gwy) return message.reply({ embeds: [Embed.error('Not Found', 'No giveaway with that message ID.')] });

    const targetUser = message.mentions.users.first();
    if (targetUser) {
      const count  = gwy.entries.filter(id => id === targetUser.id).length;
      const total  = gwy.entries.length;
      const chance = total > 0 ? ((count / total) * 100).toFixed(2) : '0.00';

      let eligInfo = '';
      if (hasRequirements(gwy)) {
        try {
          const member = await message.guild.members.fetch(targetUser.id);
          const elig   = await checkEligibility(gwy, member, message.guild);
          eligInfo = elig.eligible
            ? `\n${E.elig_pass}  Meets all requirements`
            : `\n${E.elig_fail}  Issues:\n• ${elig.issues.join('\n• ')}`;
          if (elig.msgCount !== null)
            eligInfo += `\n${E.messages}  Messages: **${elig.msgCount}**`;
        } catch (_) {}
      }
      return message.reply({ embeds: [Embed.info(`Entries for ${targetUser.username}`,
        `${E.star}  **${count}** entries  •  **${chance}%** win chance\n${E.number}  Total: **${total}**${eligInfo}`)] });
    }

    const countMap = {};
    for (const uid of gwy.entries) countMap[uid] = (countMap[uid] || 0) + 1;
    const sorted = Object.entries(countMap).sort((a, b) => b[1] - a[1]).slice(0, 15);
    const total  = gwy.entries.length;
    const uniq   = uniqueCount(gwy.entries);
    const lines  = sorted.map(([uid, cnt], i) => `\`${i + 1}.\`  <@${uid}>  **${cnt}** entries  *(${total > 0 ? ((cnt/total)*100).toFixed(1) : 0}%)*`).join('\n');

    let desc = `${E.members}  **${uniq}** unique  •  **${total}** total entries\n\n${lines}`;
    if (hasRequirements(gwy)) desc += `\n\n${E.info}  Use \`/gcheck message_id:${msgId} eligibility:true\` to check who meets requirements.`;

    await message.reply({ embeds: [Embed.info(`${gwy.prize} — Participants`, desc)] });
  },
};
