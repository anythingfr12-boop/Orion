// utils/giveawayHelper.js
'use strict';
const { MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Giveaway      = require('../models/Giveaway');
const UserActivity  = require('../models/UserActivity');
const GuildModel    = require('../models/Guild');
const Embed         = require('./embedBuilder');
const modLog        = require('./modLog');
const cfg           = require('../config/config');
const E             = cfg.EMOJIS;

// ── Draw winners from weighted entry pool ─────────────────────────────────────
function drawWinners(entries, count, guild) {
  const pool    = [...entries];
  const winners = new Set();
  let   safety  = pool.length * 3;
  while (winners.size < Math.min(count, new Set(pool).size) && pool.length > 0 && safety-- > 0) {
    const idx    = Math.floor(Math.random() * pool.length);
    const winner = pool[idx];
    if (guild.members.cache.has(winner)) winners.add(winner);
    pool.splice(idx, 1);
  }
  return [...winners];
}

function uniqueCount(entries) { return new Set(entries).size; }

// ── Join-button row ───────────────────────────────────────────────────────────
function joinRow(gwyId, isDrop = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`gwy_join:${gwyId}`)
      .setLabel(isDrop ? `${E.drop} Grab It!` : 'Join Giveaway')
      .setStyle(isDrop ? ButtonStyle.Danger : ButtonStyle.Primary)
      .setEmoji({ id: '1129413445037588549', name: 'party_cell', animated: true }),
    new ButtonBuilder()
      .setCustomId(`gwy_check:${gwyId}`)
      .setLabel('My Entries')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji({ id: '1489156840246743130', name: 'success', animated: true }),
  );
}

// ── DM winners privately ──────────────────────────────────────────────────────
async function _dmWinners(guild, gwy, winnerIds) {
  for (const winnerId of winnerIds) {
    try {
      const member = guild.members.cache.get(winnerId)
        ?? await guild.members.fetch(winnerId).catch(() => null);
      if (!member) continue;
      await member.send({
        embeds: [Embed.success(`${E.giveaway} You Won a Giveaway!`,
          `Congratulations! You won **${gwy.prize}** in **${guild.name}**!\n\n` +
          `${E.crown}  **Hosted by:** <@${gwy.hostedBy}>\n` +
          (gwy.donor ? `${E.gift}  **Donated by:** <@${gwy.donor}>\n` : '') +
          `\n${E.info}  Contact the host to claim your prize!`)],
      }).catch(() => {});
    } catch (_) {}
  }
}

// ── Embed data from a giveaway doc (single source of truth) ───────────────────
function embedData(gwy, entries = gwy.entries) {
  return {
    prize: gwy.prize, endsAt: gwy.endsAt, winners: gwy.winners, hostedBy: gwy.hostedBy,
    entries: entries.length, uniqueParticipants: uniqueCount(entries),
    description: gwy.description, bannerUrl: gwy.bannerUrl, paused: gwy.paused,
    bonusRoles: gwy.bonusRoles, requiredRoleId: gwy.requiredRoleId,
    blacklistRoleId: gwy.blacklistRoleId, donor: gwy.donor,
    dropGiveaway: gwy.dropGiveaway,
    minAccountAge: gwy.minAccountAge, minServerAge: gwy.minServerAge,
    minMessages: gwy.minMessages, minMsgChannelId: gwy.minMsgChannelId,
    mentionRequired: gwy.mentionRequired,
  };
}

// ── Refresh the live giveaway embed from the DB ───────────────────────────────
// Always re-reads the giveaway so every edit (prize, requirements, bonus
// roles, time …) shows up in the embed instantly. Components are left alone.
async function refreshGiveawayMessage(guild, gwyId) {
  try {
    const gwy = await Giveaway.findById(gwyId).lean();
    if (!gwy || gwy.ended || !gwy.messageId) return false;
    const ch = await guild.channels.fetch(gwy.channelId).catch(() => null);
    if (!ch) return false;
    const msg = await ch.messages.fetch(gwy.messageId).catch(() => null);
    if (!msg) return false;
    await msg.edit({ embeds: [Embed.giveaway(embedData(gwy))] });
    return true;
  } catch (_) { return false; }
}

// Back-compat wrapper (old signature)
async function _refreshEmbed(guild, gwy) { return refreshGiveawayMessage(guild, gwy._id); }

// ── Bonus-entry weights ───────────────────────────────────────────────────────
// Rules: a member's weight is the SINGLE highest bonus role they hold right now
// (roles are never combined / stacked). Lose the role → lose the bonus.
// Drops never have bonus roles.
function weightFor(member, bonusRoles) {
  let best = 1;
  if (!member) return best;
  for (const br of bonusRoles ?? []) {
    if (member.roles.cache.has(br.roleId) && br.entries > best) best = br.entries;
  }
  return best;
}

async function _loadMembers(guild, ids) {
  const out = new Map();
  const missing = [];
  for (const id of ids) {
    const m = guild.members.cache.get(id);
    if (m) out.set(id, m); else missing.push(id);
  }
  for (let i = 0; i < missing.length; i += 100) {
    const got = await guild.members.fetch({ user: missing.slice(i, i + 100) }).catch(() => null);
    if (got) for (const [id, m] of got) out.set(id, m);
  }
  return out;
}

// Entries array rebuilt from CURRENT roles. Users whose member can't be loaded
// (left the server) keep their stored copy count so nothing is silently lost.
async function effectiveEntries(guild, gwy) {
  const stored = new Map();
  for (const id of gwy.entries) stored.set(id, (stored.get(id) ?? 0) + 1);
  const bonusRoles = gwy.dropGiveaway ? [] : (gwy.bonusRoles ?? []);
  const gdoc = await GuildModel.findOne({ guildId: guild.id }, 'gwyBlacklistRoleId').lean();
  const banned = [gdoc?.gwyBlacklistRoleId, gwy.blacklistRoleId].filter(Boolean);
  const members = (bonusRoles.length || banned.length) ? await _loadMembers(guild, [...stored.keys()]) : new Map();
  const out = [];
  for (const [id, had] of stored) {
    const m = members.get(id);
    // blacklisted since entering (server-wide or this giveaway's role) → out of the draw
    if (m && banned.some(r => m.roles.cache.has(r))) continue;
    const n = bonusRoles.length ? (m ? weightFor(m, bonusRoles) : Math.min(had, 1)) : 1;
    for (let i = 0; i < n; i++) out.push(id);
  }
  return out;
}

// Per-giveaway lock so a role-sync can't interleave with a join/leave.
const _locks = new Map();
function withLock(id, fn) {
  const prev = _locks.get(id) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  _locks.set(id, next);
  next.finally(() => { if (_locks.get(id) === next) _locks.delete(id); }).catch(() => {});
  return next;
}

// Persist re-weighted entries. Returns the fresh doc.
function syncEntries(guild, gwyId) {
  return withLock(String(gwyId), async () => {
    const gwy = await Giveaway.findById(gwyId);
    if (!gwy) return null;
    const next = await effectiveEntries(guild, gwy);
    const same = next.length === gwy.entries.length &&
      [...next].sort().join() === [...gwy.entries].sort().join();
    if (!same) { gwy.entries = next; await gwy.save(); }
    return gwy;
  });
}

// Cheap single-member version used by the role-change listener.
function syncMember(guild, gwyId, member) {
  return withLock(String(gwyId), async () => {
    const gwy = await Giveaway.findById(gwyId, 'entries bonusRoles dropGiveaway ended');
    if (!gwy || gwy.ended) return false;
    const have = gwy.entries.filter(id => id === member.id).length;
    if (!have) return false;
    const want = gwy.dropGiveaway ? 1 : weightFor(member, gwy.bonusRoles);
    if (want === have) return false;
    await Giveaway.updateOne({ _id: gwyId }, { $pull: { entries: member.id } });
    await Giveaway.updateOne({ _id: gwyId }, { $push: { entries: { $each: Array(want).fill(member.id) } } });
    return true;
  });
}

// Debounced embed refresh (role changes can arrive in bursts)
const _refreshTimers = new Map();
function refreshSoon(guild, gwyId, delay = 2500) {
  const k = String(gwyId);
  clearTimeout(_refreshTimers.get(k));
  _refreshTimers.set(k, setTimeout(() => {
    _refreshTimers.delete(k);
    refreshGiveawayMessage(guild, gwyId);
  }, delay));
}

// ── End-of-giveaway scheduling (safe for edited durations) ────────────────────
// One timer per giveaway. When it fires it re-checks the DB: if the end time
// was moved later (/gwyedit) it simply re-arms instead of ending early.
// Delays are capped below Node's 2^31-1 ms setTimeout limit.
const _endTimers = new Map();
const MAX_DELAY = 2_000_000_000;
function scheduleEnd(gwyId, guild, endsAt = null) {
  const id = String(gwyId);
  clearTimeout(_endTimers.get(id));
  const arm = async (endSec) => {
    const remain = endSec * 1000 - Date.now();
    if (remain > 0) {
      _endTimers.set(id, setTimeout(async () => {
        try {
          const g = await Giveaway.findById(id, 'ended endsAt').lean();
          if (!g || g.ended) { _endTimers.delete(id); return; }
          if (g.endsAt * 1000 - Date.now() > 500) return arm(g.endsAt);
          _endTimers.delete(id);
          await endGiveaway(id, guild);
        } catch (err) { console.error('[Giveaway] scheduled end failed', err); }
      }, Math.min(remain, MAX_DELAY)));
    } else {
      _endTimers.delete(id);
      await endGiveaway(id, guild);
    }
  };
  if (endsAt != null) return arm(endsAt);
  return Giveaway.findById(id, 'endsAt ended').lean().then(g => { if (g && !g.ended) return arm(g.endsAt); });
}

// ── Handle button: join / leave giveaway ──────────────────────────────────────
async function handleGiveawayJoin(interaction, giveawayId) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const gwy = await Giveaway.findById(giveawayId);
  if (!gwy || gwy.ended || Date.now() / 1000 > gwy.endsAt)
    return interaction.editReply({ embeds: [Embed.error('Giveaway Over', 'This giveaway has already ended.')] });
  if (gwy.paused)
    return interaction.editReply({ embeds: [Embed.warn('Paused', `${E.paused}  This giveaway is paused. Please wait.`)] });

  const userId = interaction.user.id;
  const member = interaction.member;

  // ── Role checks ───────────────────────────────────────────────────────────
  if (gwy.requiredRoleId && !member.roles.cache.has(gwy.requiredRoleId))
    return interaction.editReply({ embeds: [Embed.error('Missing Role', `${E.shield}  You need <@&${gwy.requiredRoleId}> to enter.`)] });
  if (gwy.blacklistRoleId && member.roles.cache.has(gwy.blacklistRoleId))
    return interaction.editReply({ embeds: [Embed.error('Ineligible', `${E.error}  Your role prevents you from entering this giveaway.`)] });
  // Server-wide giveaway blacklist (/setgwyblacklist)
  const gdoc = await GuildModel.findOne({ guildId: interaction.guildId }, 'gwyBlacklistRoleId').lean();
  if (gdoc?.gwyBlacklistRoleId && member.roles.cache.has(gdoc.gwyBlacklistRoleId))
    return interaction.editReply({ embeds: [Embed.error('Blacklisted', `${E.error}  You are blacklisted from entering giveaways in this server.`)] });

  // ── Account age check ─────────────────────────────────────────────────────
  if ((gwy.minAccountAge ?? 0) > 0) {
    const ageDays = (Date.now() - interaction.user.createdTimestamp) / 86_400_000;
    if (ageDays < gwy.minAccountAge)
      return interaction.editReply({ embeds: [Embed.error('Account Too New',
        `${E.shield}  Your account must be **${gwy.minAccountAge}d** old to enter.\n${E.number}  Your account age: **${Math.floor(ageDays)}d**`)] });
  }

  // ── Server membership age check ───────────────────────────────────────────
  if ((gwy.minServerAge ?? 0) > 0 && member.joinedTimestamp) {
    const srvDays = (Date.now() - member.joinedTimestamp) / 86_400_000;
    if (srvDays < gwy.minServerAge)
      return interaction.editReply({ embeds: [Embed.error('Too New to Server',
        `${E.shield}  You must have been in this server **${gwy.minServerAge}d** to enter.\n${E.number}  You joined: **${Math.floor(srvDays)}d** ago`)] });
  }

  // ── Message count check ───────────────────────────────────────────────────
  // Drop giveaways use a fresh, drop-scoped counter (dropMsgCounts) that only
  // counts messages sent in the drop's own channel AFTER the drop started —
  // never the lifetime UserActivity count regular giveaways use. This means
  // pre-existing chat history can never satisfy a drop's requirement, and the
  // requirement must be genuinely completed DURING the drop to be eligible.
  if ((gwy.minMessages ?? 0) > 0) {
    const count = gwy.dropGiveaway
      ? (gwy.dropMsgCounts?.get?.(userId) ?? gwy.dropMsgCounts?.[userId] ?? 0)
      : await UserActivity.getCount(interaction.guildId, userId, gwy.minMsgChannelId ?? '*');

    if (count < gwy.minMessages) {
      const where = gwy.dropGiveaway
        ? `in this channel since the drop started`
        : (gwy.minMsgChannelId ? `in <#${gwy.minMsgChannelId}>` : 'in this server');
      return interaction.editReply({ embeds: [Embed.error('Not Enough Messages',
        `${E.messages}  You need **${gwy.minMessages}** messages ${where} to enter.\n` +
        `${E.number}  You currently have: **${count}** counted messages.\n\n` +
        `${E.info}  Note: Only messages sent while the bot was online count. Spam messages (3+ in a row) are not counted.` +
        (gwy.dropGiveaway ? `\n${E.info}  Keep chatting — you can try again as soon as you qualify!` : ''))] });
    }
  }

  // ── Mention requirement check ─────────────────────────────────────────────
  if (gwy.mentionRequired) {
    const hasMentioned = await UserActivity.hasMentioned(interaction.guildId, userId, gwy.mentionRequired);
    if (!hasMentioned)
      return interaction.editReply({ embeds: [Embed.error('Requirement Not Met',
        `${E.messages}  You must have mentioned <@${gwy.mentionRequired}> somewhere in this server to enter.\n` +
        `${E.info}  Send a message tagging them, then try again!`)] });
  }

  // ── Toggle: leave if already entered ─────────────────────────────────────
  if (gwy.entries.includes(userId)) {
    await Giveaway.updateOne({ _id: giveawayId }, { $pull: { entries: userId } });
    const fresh = await Giveaway.findById(giveawayId);
    await refreshGiveawayMessage(interaction.guild, giveawayId);
    return interaction.editReply({ embeds: [Embed.warn('Left Giveaway',
      `${E.leave}  You left **${gwy.prize}**.\n${E.info}  Total entries: **${fresh.entries.length}**`)] });
  }

  // ── Join with bonus entries ───────────────────────────────────────────────
  // Drops never get bonus/extra entries — every qualifying entrant gets
  // exactly 1 entry into the random draw, same as a giveaway with no bonus
  // roles configured. Bonus roles only apply to regular /gstart giveaways.
  // Only the single HIGHEST role the member holds right now counts — never combined.
  const bonusRoles = gwy.dropGiveaway ? [] : (gwy.bonusRoles ?? []);
  const myEntries  = weightFor(member, bonusRoles);
  const extraEntries = myEntries - 1;
  const matchedRole = extraEntries > 0
    ? bonusRoles.filter(br => member.roles.cache.has(br.roleId)).sort((a, b) => b.entries - a.entries)[0]
    : null;
  const newEntries = Array(myEntries).fill(userId);
  await Giveaway.updateOne({ _id: giveawayId }, { $push: { entries: { $each: newEntries } } });
  const fresh = await Giveaway.findById(giveawayId);
  await refreshGiveawayMessage(interaction.guild, giveawayId);

  const bonusNote = extraEntries > 0
    ? `\n${E.star}  Bonus: **+${extraEntries}** extra entr${extraEntries === 1 ? 'y' : 'ies'} from <@&${matchedRole.roleId}>`
    : '';

  return interaction.editReply({
    embeds: [Embed.success('Entered!',
      `${E.giveaway}  You joined **${gwy.prize}**!\n` +
      `${E.number}  Your entries: **${myEntries}**${bonusNote}\n` +
      `${E.members}  Unique participants: **${uniqueCount(fresh.entries)}**\n` +
      `${E.sparkle}  Total entries: **${fresh.entries.length}**`)],
  });
}

// ── Handle button: check my entries ──────────────────────────────────────────
async function handleGiveawayCheckSelf(interaction, giveawayId) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const gwy = await Giveaway.findById(giveawayId);
  if (!gwy) return interaction.editReply({ embeds: [Embed.error('Not Found', 'Giveaway not found.')] });

  const userId  = interaction.user.id;
  const myCount = gwy.entries.filter(id => id === userId).length;
  const total   = gwy.entries.length;
  const uniq    = uniqueCount(gwy.entries);
  const chance  = total > 0 ? ((myCount / total) * 100).toFixed(2) : '0.00';

  return interaction.editReply({
    embeds: [Embed.info('Your Entries',
      `${E.giveaway}  **${gwy.prize}**\n\n` +
      `${E.number}  Your entries: **${myCount}**\n` +
      `${E.star}  Win chance: **${chance}%**\n` +
      `${E.members}  Participants: **${uniq}**\n` +
      `${E.sparkle}  Total entries: **${total}**\n` +
      (myCount === 0 ? `\n${E.info}  You haven't joined yet — click **Join Giveaway**!` : ''))],
  });
}

// ── End a giveaway ────────────────────────────────────────────────────────────
async function endGiveaway(gwyId, guild) {
  const gwy = await Giveaway.findById(gwyId);
  if (!gwy || gwy.ended) return;
  await Giveaway.updateOne({ _id: gwyId }, { ended: true });

  const ch  = guild.channels.cache.get(gwy.channelId);
  const msg = ch ? await ch.messages.fetch(gwy.messageId).catch(() => null) : null;

  // Re-weight by CURRENT roles: lost a bonus role → bonus gone; blacklisted since joining → out.
  if (gwy.entries.length) {
    gwy.entries = await effectiveEntries(guild, gwy);
    await Giveaway.updateOne({ _id: gwyId }, { entries: gwy.entries });
  }

  // No entries → nobody wins
  if (!gwy.entries.length) {
    const embed = Embed.giveaway({ prize: gwy.prize, endsAt: gwy.endsAt, winners: gwy.winners, hostedBy: gwy.hostedBy, entries: 0, ended: true, winnerIds: [], bonusRoles: gwy.bonusRoles, donor: gwy.donor, dropGiveaway: gwy.dropGiveaway });
    if (msg) await msg.edit({ embeds: [embed], components: [] }).catch(() => {});
    if (ch)  await ch.send({ embeds: [Embed.warn(gwy.dropGiveaway ? 'Drop Expired — No Entries' : 'Giveaway Ended — No Winners', `${E.error}  **${gwy.prize}** ended with no entries.`)] }).catch(() => {});
    return;
  }

  await guild.members.fetch({ user: [...new Set(gwy.entries)] }).catch(() => {});
  // Winners are ALWAYS drawn at random from the (re-weighted) entries — no overrides.
  const winnerIds = drawWinners(gwy.entries, gwy.winners, guild);
  await Giveaway.updateOne({ _id: gwyId }, { winnerIds });

  const embed = Embed.giveaway({
    prize: gwy.prize, endsAt: gwy.endsAt, winners: gwy.winners, hostedBy: gwy.hostedBy,
    entries: gwy.entries.length, uniqueParticipants: uniqueCount(gwy.entries),
    ended: true, winnerIds, bonusRoles: gwy.bonusRoles, donor: gwy.donor,
    dropGiveaway: gwy.dropGiveaway,
  });
  if (msg) await msg.edit({ embeds: [embed], components: [] }).catch(() => {});

  const mentions = winnerIds.map(id => `<@${id}>`).join(', ');
  if (ch) await ch.send({
    content: `${E.crown}  Congratulations ${mentions}! You won **${gwy.prize}**! ${E.giveaway}`,
    embeds:  [Embed.success(`Giveaway Over — ${gwy.prize}`,
      `${E.crown}  **Winner(s):** ${mentions}\n` +
      `${E.members}  Unique participants: **${uniqueCount(gwy.entries)}**\n` +
      `${E.sparkle}  Total entries: **${gwy.entries.length}**\n` +
      `${E.info}  Hosted by <@${gwy.hostedBy}>` +
      (gwy.donor ? `\n${E.gift}  Donated by <@${gwy.donor}>` : ''))],
  }).catch(() => {});

  await _dmWinners(guild, gwy, winnerIds);

  await modLog.sendGwyLog(guild, Embed.log('Giveaway Ended', E.giveaway, [
    { name: `${E.trophy}  Prize`,          value: gwy.prize,                         inline: true  },
    { name: `${E.members}  Participants`,  value: `**${uniqueCount(gwy.entries)}**`,  inline: true  },
    { name: `${E.sparkle}  Total Entries`, value: `**${gwy.entries.length}**`,        inline: true  },
    { name: `${E.crown}  Winner(s)`,       value: mentions,                           inline: false },
    { name: `${E.info}  Hosted by`,        value: `<@${gwy.hostedBy}>`,               inline: true  },
    { name: `${E.clock}  Channel`,         value: `<#${gwy.channelId}>`,              inline: true  },
    ...(gwy.donor ? [{ name: `${E.gift}  Donor`, value: `<@${gwy.donor}>`, inline: true }] : []),
  ]));
}

module.exports = {
  handleGiveawayJoin, handleGiveawayCheckSelf, drawWinners, uniqueCount, joinRow, endGiveaway,
  refreshGiveawayMessage, refreshSoon, embedData, weightFor, effectiveEntries, syncEntries, syncMember,
  scheduleEnd, withLock,
};
