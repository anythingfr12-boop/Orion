// utils/embedBuilder.js  —  Premium Embed Factory v3
'use strict';

const { EmbedBuilder } = require('discord.js');
const cfg = require('../config/config');
const E   = cfg.EMOJIS;
const C   = cfg.COLORS;

// Safely validate a URL before passing it to setImage/setThumbnail.
// Only accepts direct image/GIF links — rejects HTML page URLs (e.g. tenor.com/view/...).
// Accepted: direct .gif/.png/.jpg/.webp links, or URLs from known image CDNs.
const IMAGE_CDNS = [
  'media.tenor.com',
  'media1.tenor.com',
  'media2.tenor.com',
  'media.giphy.com',
  'i.imgur.com',
  'cdn.discordapp.com',
  'media.discordapp.net',
  'i.giphy.com',
];
const IMAGE_EXTS = /\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i;

function safeUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    // Accept if it has a direct image extension
    if (IMAGE_EXTS.test(u.pathname)) return url;
    // Accept if it is from a known image CDN
    if (IMAGE_CDNS.some(cdn => u.hostname === cdn || u.hostname.endsWith('.' + cdn))) return url;
    return null;
  } catch {
    return null;
  }
}

function base(color, botName) {
  const name = botName || cfg.BOT_NAME;
  return new EmbedBuilder()
    .setColor(color)
    .setTimestamp()
    .setFooter({ text: `✦ ${name}` });
}

function progressBar(current, max, length = 18) {
  const pct    = Math.min(current / max, 1);
  const filled = Math.round(pct * length);
  const empty  = length - filled;
  return `\`${'█'.repeat(filled)}${'░'.repeat(empty)}\` **${Math.round(pct * 100)}%**`;
}

function posEmoji(rank) {
  if (rank === 1) return E.pos1;
  if (rank === 2) return E.pos2;
  if (rank === 3) return E.pos3;
  return `\`#${rank}\``;
}

module.exports = {
  safeUrl,
  success(title, description, fields = []) {
    const e = base(C.SUCCESS).setTitle(`${E.success}  ${title}`).setDescription(description || '\u200b');
    if (fields.length) e.addFields(fields);
    return e;
  },

  error(title, description) {
    return base(C.ERROR).setTitle(`${E.error}  ${title}`).setDescription(description || '\u200b');
  },

  warn(title, description, fields = []) {
    const e = base(C.WARN).setTitle(`${E.warn}  ${title}`).setDescription(description || '\u200b');
    if (fields.length) e.addFields(fields);
    return e;
  },

  info(title, description, fields = []) {
    const e = base(C.INFO).setTitle(`${E.info}  ${title}`).setDescription(description || '\u200b');
    if (fields.length) e.addFields(fields);
    return e;
  },

  // ── "No Permission" embed — shows exactly what's needed ───────────────────
  noPermission(requiredPerm = null, isBot = false) {
    const who  = isBot ? 'I don\'t' : 'You don\'t';
    const desc = requiredPerm
      ? `${who} have the **\`${requiredPerm}\`** permission required to run this command.\n\n` +
        `${E.info}  Contact a server administrator if you believe this is a mistake.`
      : `${who} have the required permissions to use this command.\n\n` +
        `${E.info}  Contact a server administrator if you believe this is a mistake.`;
    return base(C.ERROR)
      .setTitle(`${E.error}  Access Denied`)
      .setDescription(desc);
  },

  // ── Missing argument embed — shows proper usage ────────────────────────────
  missingArgs(commandName, usage, description = null) {
    return base(C.WARN)
      .setTitle(`${E.warn}  Missing Arguments`)
      .setDescription(
        `${description ?? `You're missing required arguments for \`${commandName}\`.`}\n\n` +
        `**Usage:**\n` +
        `\`\`\`\n${usage}\n\`\`\`\n` +
        `${E.info}  \`<required>\` \`[optional]\``
      );
  },

  // ── Invalid argument embed ──────────────────────────────────────────────────
  invalidArg(argName, expected, got = null) {
    return base(C.WARN)
      .setTitle(`${E.warn}  Invalid Argument`)
      .setDescription(
        `${E.error}  **${argName}** — ${expected}` +
        (got ? `\n${E.info}  You provided: \`${got}\`` : '')
      );
  },

  mod(action, targetUser, moderator, reason, extra = []) {
    return base(C.MOD)
      .setTitle(`${E.mod}  Moderation  •  ${action}`)
      .setThumbnail(targetUser.displayAvatarURL?.({ dynamic: true }) ?? null)
      .addFields(
        { name: `${E.mod}  Target`,       value: `<@${targetUser.id}>\n\`${targetUser.tag ?? targetUser.username}\``, inline: true },
        { name: `${E.shield}  Moderator`, value: `<@${moderator.id}>\n\`${moderator.tag ?? moderator.username ?? moderator}\``, inline: true },
        { name: '\u200b', value: '\u200b', inline: true },
        { name: `${E.info}  Reason`, value: `\`\`\`${reason}\`\`\``, inline: false },
        ...extra,
      );
  },

  dmNotice(action, guildName, moderatorTag, reason, emoji) {
    return base(C.WARN)
      .setTitle(`${emoji}  You received a **${action}**`)
      .setDescription(
        `> **Server:** **${guildName}**\n` +
        `> **Moderator:** \`${moderatorTag}\`\n` +
        `> **Reason:**\n\`\`\`${reason}\`\`\`\n\n` +
        `If you believe this is unfair, please contact server staff.`,
      );
  },

  log(event, emoji, fields = [], description = null) {
    const e = base(C.LOG).setTitle(`${emoji}  ${event}`).addFields(fields);
    if (description) e.setDescription(description);
    return e;
  },

  giveaway({
    prize, endsAt, winners, hostedBy, entries, uniqueParticipants,
    description, bannerUrl, ended, winnerIds, paused, bonusRoles,
    requiredRoleId, blacklistRoleId, donor, dropGiveaway,
    minAccountAge, minServerAge, minMessages, minMsgChannelId, mentionRequired,
  }) {
    const color = paused ? C.PAUSED : ended ? C.GOLD : C.GIVEAWAY;
    const ts    = endsAt;

    let statusLine;
    if (paused)            statusLine = `${E.paused}  **PAUSED**`;
    else if (ended)        statusLine = `${E.trophy}  **ENDED**`;
    else if (dropGiveaway) statusLine = `${E.drop}  **DROP — Ends: <t:${ts}:R>**  (winner${winners > 1 ? 's' : ''} drawn randomly!)`;
    else                   statusLine = `${E.clock}  Ends: <t:${ts}:R>  (<t:${ts}:F>)`;

    let desc = `${statusLine}\n\n`;
    desc += `${E.crown}  **Winners:** ${winners}\n`;
    desc += `${E.members}  **Entries:** ${uniqueParticipants ?? 0} unique  •  ${entries ?? 0} total\n`;
    desc += `${E.info}  **Hosted by:** <@${hostedBy}>\n`;
    if (donor) desc += `${E.gift}  **Donated by:** <@${donor}>\n`;

    if (ended && winnerIds?.length) {
      desc += `\n${E.trophy}  **Winner(s):** ${winnerIds.map(id => `<@${id}>`).join(', ')}`;
    } else if (ended) {
      desc += `\n${E.error}  No winners (no entries)`;
    }

    if (description) desc += `\n\n> ${E.requirements}  ${description}`;

    // ── Bonus entry roles — shown in description for max visibility ───────────
    if (bonusRoles?.length) {
      desc += `\n\n__**${E.star}  Bonus Entry Roles**__\n`;
      desc += bonusRoles.map(r =>
        `┣  <@&${r.roleId}>  ➜  **${r.entries}×** entries${r.label ? `  *(${r.label})*` : ''}`
      ).join('\n');
    }

    // ── Requirements — shown in description with underline for visibility ─────
    const reqs = [];
    if ((minAccountAge  ?? 0) > 0) reqs.push(`┣  ${E.shield}  __Account age:__ **${minAccountAge}d** minimum`);
    if ((minServerAge   ?? 0) > 0) reqs.push(`┣  ${E.join}  __Server age:__ **${minServerAge}d** minimum`);
    if ((minMessages    ?? 0) > 0) {
      const where = dropGiveaway
        ? 'in this channel since the drop started'
        : (minMsgChannelId ? `in <#${minMsgChannelId}>` : 'server-wide');
      reqs.push(`┣  ${E.messages}  __Messages:__ **${minMessages}+** ${where}`);
    }
    if (mentionRequired) reqs.push(`┣  ${E.star}  __Mention:__ must have pinged <@${mentionRequired}>`);
    if (requiredRoleId)  reqs.push(`┣  ${E.role}  __Required role:__ <@&${requiredRoleId}>`);
    if (blacklistRoleId) reqs.push(`┣  ${E.error}  __Excluded role:__ <@&${blacklistRoleId}>`);

    if (reqs.length) {
      desc += `\n\n__**${E.requirements}  Requirements to Enter**__\n`;
      desc += reqs.join('\n');
    }

    const e = new EmbedBuilder()
      .setColor(color)
      .setTitle(`${E.giveaway}  ${prize}`)
      .setDescription(desc)
      .setTimestamp()
      .setFooter({ text: `✦ ${cfg.BOT_NAME}` });

    const validBanner = safeUrl(bannerUrl);
    if (validBanner) e.setImage(validBanner);
    return e;
  },

  rank(member, xpData, rank, levelXp, nextXp) {
    const bar = progressBar(levelXp, nextXp);
    const e = base(C.XP)
      .setTitle(`${E.rank}  Rank Card  •  **${member.guild?.name ?? 'Server'}**`)
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
      .setDescription(`### ${E.sparkle}  ${member.user.username}\n${E.xp}  **Level ${xpData.level}**  ${E.fire}  Rank **#${rank}**`)
      .addFields(
        { name: `${E.star}  Total XP`,    value: `**${xpData.xp.toLocaleString()}** XP`, inline: true },
        { name: `${E.rank}  Rank`,        value: `**#${rank}**`,                          inline: true },
        { name: `${E.xp}  Level`,         value: `**${xpData.level}**`,                  inline: true },
        { name: `${E.messages}  Messages`, value: `**${(xpData.messageCount ?? 0).toLocaleString()}**`, inline: true },
        { name: `${E.loading}  Progress → Level ${xpData.level + 1}`,
          value: `${bar}\n**${levelXp.toLocaleString()}** / **${nextXp.toLocaleString()}** XP`,
          inline: false },
      );
    return e;
  },

  leaderboard(guildName, entries, page, totalPages, type = 'All-Time', callerId = null) {
    const typeEmoji = { Weekly: E.sparkle, Daily: E.fire, 'All-Time': E.trophy }[type] ?? E.rank;
    const desc = entries.length
      ? entries.map((entry, i) => {
          const gr   = (page - 1) * cfg.LB_PAGE_SIZE + i + 1;
          const you  = entry.userId === callerId ? '  `← you`' : '';
          const msgs = entry.messageCount > 0 ? `  •  ${E.messages} **${entry.messageCount.toLocaleString()}** msgs` : '';
          return `${posEmoji(gr)}  <@${entry.userId}>  •  **${entry.xp.toLocaleString()} XP**  •  Lv **${entry.level}**${msgs}${you}`;
        }).join('\n\n')
      : `${E.info}  No data yet.`;
    return base(C.XP)
      .setTitle(`${typeEmoji}  **${type} Leaderboard**  ——  **${guildName}**  ${typeEmoji}`)
      .setDescription(desc)
      .setFooter({ text: `✦ ${cfg.BOT_NAME}  •  Page ${page} / ${totalPages}` })
      .setTimestamp();
  },

  ticketPanel(panelData, types = null) {
    const list = (types ?? []).map(t =>
      `${t.emoji ? t.emoji + '  ' : ''}**${t.label}**${t.description ? `  —  ${t.description}` : ''}`);
    const e = base(panelData.panelColor ? parseInt(panelData.panelColor.replace('#', ''), 16) : C.TICKET)
      .setTitle(`${E.ticket}  ${panelData.panelTitle}`)
      .setDescription(`${panelData.panelDesc}${list.length ? '\n\u200b\n' + list.join('\n') + '\n' : ''}`)
      .addFields(
        { name: `${E.info}  How it works`, value: 'Pick the option that matches your request. A ticket channel will be created for you and staff will assist you shortly.', inline: false },
      );
    const gifUrl = safeUrl(panelData.panelGifUrl) || safeUrl(cfg.DEFAULT_TICKET_GIF);
    if (gifUrl) e.setImage(gifUrl);
    return e;
  },

  ticketWelcome(type, ownerId, welcomeMsg, ticketNumber, guildName, typeEmoji = null) {
    const tEmoji = typeEmoji || { support: E.support, donate: E.donate, partner: E.partner, report: E.warn_mod, other: E.ticket }[type] || E.ticket;
    return base(C.TICKET)
      .setTitle(`${tEmoji}  Ticket  #${String(ticketNumber).padStart(4, '0')}  —  **${guildName}**`)
      .setDescription(
        `${E.sparkle}  Welcome, <@${ownerId}>!\n\n` +
        `> ${welcomeMsg}\n\n` +
        `${E.clock}  A staff member will assist you **shortly**.\n` +
        `${E.info}  Use the buttons below to manage this ticket.\n` +
        `${E.warn}  Please **do not ping staff** — they will get to you as soon as possible.`,
      )
      .addFields(
        { name: `${E.info}  Type`,   value: `\`${type}\``, inline: true },
        { name: `${E.crown}  Owner`, value: `<@${ownerId}>`, inline: true },
        { name: `${E.clock}  Opened`, value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true },
      );
  },

  ticketLog(action, ticket, actor, emoji) {
    return base(C.LOG)
      .setTitle(`${emoji}  Ticket ${action}  •  #${String(ticket.ticketNumber ?? 0).padStart(4, '0')}`)
      .addFields(
        { name: `${E.ticket}  Type`,   value: `\`${ticket.type}\``,   inline: true },
        { name: `${E.crown}  Owner`,   value: `<@${ticket.ownerId}>`, inline: true },
        { name: `${E.shield}  Actor`,  value: `<@${actor.id}>`,       inline: true },
        { name: `${E.info}  Status`,   value: `\`${ticket.status}\``, inline: true },
      );
  },

  userInfo(member, user) {
    const badges = [];
    if (user.flags?.has('Staff'))                badges.push(`${E.badge_staff} Discord Staff`);
    if (user.flags?.has('Partner'))              badges.push(`${E.badge_partner} Discord Partner`);
    if (user.flags?.has('Hypesquad'))            badges.push(`${E.badge_hypesquad} HypeSquad Events`);
    if (user.flags?.has('HypeSquadOnlineHouse1')) badges.push(`${E.badge_house} HypeSquad Bravery`);
    if (user.flags?.has('HypeSquadOnlineHouse2')) badges.push(`${E.badge_house} HypeSquad Brilliance`);
    if (user.flags?.has('HypeSquadOnlineHouse3')) badges.push(`${E.badge_house} HypeSquad Balance`);
    if (user.flags?.has('BugHunterLevel1'))      badges.push(`${E.badge_bug} Bug Hunter`);
    if (user.flags?.has('BugHunterLevel2'))      badges.push(`${E.badge_bug_gold} Bug Hunter Gold`);
    if (user.flags?.has('VerifiedDeveloper'))    badges.push(`${E.badge_botdev} Verified Bot Dev`);
    if (user.flags?.has('ActiveDeveloper'))      badges.push(`${E.badge_activedev} Active Developer`);
    if (user.flags?.has('PremiumEarlySupporter')) badges.push(`${E.badge_supporter} Early Supporter`);
    if (user.flags?.has('CertifiedModerator'))   badges.push(`${E.badge_mod} Certified Moderator`);
    if (user.bot)                                badges.push(`${E.robot} Bot`);

    const roles = member
      ? [...member.roles.cache.values()]
          .filter(r => r.id !== member.guild.id)
          .sort((a, b) => b.position - a.position)
          .slice(0, 10)
          .map(r => `<@&${r.id}>`)
          .join(', ') || 'None'
      : 'N/A';

    const status = cfg.USE_PRESENCE ? (member?.presence?.status ?? 'offline') : 'unknown';
    const statusMap = { online: `${E.online} Online`, idle: `${E.status_idle} Idle`, dnd: `${E.status_dnd} Do Not Disturb`, offline: `${E.status_offline} Offline`, unknown: `${E.unknown} Not tracked` };

    return base(C.UTILITY)
      .setTitle(`${E.user}  User Info  —  ${user.username}`)
      .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
      .addFields(
        { name: `${E.id}  User ID`,       value: `\`${user.id}\``,                                                    inline: true  },
        { name: `${E.robot}  Bot`,        value: user.bot ? 'Yes' : 'No',                                             inline: true  },
        { name: `${E.calendar}  Created`, value: `<t:${Math.floor(user.createdTimestamp / 1000)}:F>`,                 inline: false },
        { name: `${E.join}  Joined`,      value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F>` : 'N/A', inline: false },
        { name: `${E.online}  Status`,    value: statusMap[status] ?? `${E.status_offline} Offline`,                                    inline: true  },
        { name: `${E.sparkle}  Nickname`, value: member?.nickname ?? 'None',                                          inline: true  },
        { name: `${E.role}  Roles (${member ? member.roles.cache.size - 1 : 0})`, value: roles,                              inline: false },
        { name: `${E.shield}  Badges`,    value: badges.length ? badges.join(', ') : 'None',                          inline: false },
      );
  },

  serverInfo(guild, memberCount, onlineCount) {
    const features = guild.features?.slice(0, 5).map(f => `\`${f.toLowerCase().replace(/_/g, ' ')}\``).join(', ') || 'None';
    return base(C.SERVER)
      .setTitle(`${E.server}  Server Info  —  ${guild.name}`)
      .setThumbnail(safeUrl(guild.iconURL({ dynamic: true, size: 256 })) ?? null)
      .setImage(safeUrl(guild.bannerURL({ size: 1024 })) ?? null)
      .addFields(
        { name: `${E.id}  Server ID`,       value: `\`${guild.id}\``,                                               inline: true  },
        { name: `${E.crown}  Owner`,         value: `<@${guild.ownerId}>`,                                           inline: true  },
        { name: `${E.calendar}  Created`,    value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:F>`,           inline: false },
        { name: `${E.members}  Members`,     value: `**${memberCount.toLocaleString()}** total`,                     inline: true  },
        ...(onlineCount == null ? [] : [{ name: `${E.online}  Online`, value: `**${onlineCount.toLocaleString()}** members`, inline: true }]),
        { name: `${E.boost}  Boost Level`,   value: `**Level ${guild.premiumTier}** (${guild.premiumSubscriptionCount ?? 0} boosts)`, inline: true  },
        { name: `${E.info}  Channels`,       value: `**${guild.channels.cache.filter(c => c.isTextBased()).size}** text  •  **${guild.channels.cache.filter(c => c.isVoiceBased()).size}** voice`, inline: false },
        { name: `${E.role}  Roles`,          value: `**${guild.roles.cache.size}**`,                                 inline: true  },
        { name: `${E.sparkle}  Emojis`,      value: `**${guild.emojis.cache.size}**`,                                inline: true  },
        { name: `${E.shield}  Features`,     value: features,                                                        inline: false },
        { name: `${E.lock}  Verification`,   value: `\`${guild.verificationLevel}\``,                                inline: true  },
      );
  },

  raw: base,
  progressBar,
  posEmoji,
};
