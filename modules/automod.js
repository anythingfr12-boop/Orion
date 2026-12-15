// ─────────────────────────────────────────────────────────────────────────────
//   modules/automod.js — Dyno-style automod (spam, invites, links, caps,
//   mentions, emojis, bad words). Runs on every guild message.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const { PermissionsBitField, EmbedBuilder } = require('discord.js');
const { getConfig } = require('../utils/guildConfig');
const E = require('../config/config').EMOJIS;
const modLog  = require('../utils/modLog');
const Warning = require('../models/Warning');
const logger  = require('../utils/logger');

const INVITE_RE = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|invite\.gg)\/([a-z0-9-]+)/i;
const URL_RE    = /\bhttps?:\/\/([^\s/<>]+)[^\s<>]*/gi;
const EMOJI_RE  = /<a?:\w{2,32}:\d{17,20}>|\p{Extended_Pictographic}/gu;

const spamWindows = new Map();    // guildId:userId -> number[] timestamps
setInterval(() => {               // keep memory bounded
  const cutoff = Date.now() - 120_000;
  for (const [k, v] of spamWindows) if (!v.length || v[v.length - 1] < cutoff) spamWindows.delete(k);
}, 60_000).unref();

function exempt(message, conf, mgrRoles) {
  const m = message.member;
  if (!m) return true;
  if (m.id === message.guild.ownerId) return true;
  if (m.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  if (conf.ignoredChannelIds.includes(message.channelId)) return true;
  if (m.roles.cache.some(r => conf.ignoredRoleIds.includes(r.id) || mgrRoles.includes(r.id))) return true;
  return false;
}

function detect(message, rules) {
  const content = message.content ?? '';

  if (rules.spam.enabled) {
    const key = `${message.guildId}:${message.author.id}`;
    const now = Date.now(), win = spamWindows.get(key) ?? [];
    win.push(now);
    const recent = win.filter(t => now - t <= rules.spam.seconds * 1000);
    spamWindows.set(key, recent);
    if (recent.length >= rules.spam.messages) { spamWindows.delete(key); return { rule: 'spam', reason: 'Sending messages too quickly' }; }
  }
  if (rules.invites.enabled) {
    const m = content.match(INVITE_RE);
    if (m) return { rule: 'invites', reason: 'Posting Discord invites' };
  }
  if (rules.links.enabled) {
    for (const m of content.matchAll(URL_RE)) {
      const host = m[1].toLowerCase().replace(/^www\./, '');
      if (!rules.links.whitelist.some(w => host === w || host.endsWith('.' + w))) return { rule: 'links', reason: 'Posting links' };
    }
  }
  if (rules.caps.enabled && content.length >= rules.caps.minLength) {
    const letters = content.replace(/[^a-z]/gi, '');
    if (letters.length >= 8 && (letters.replace(/[^A-Z]/g, '').length / letters.length) * 100 >= rules.caps.percent)
      return { rule: 'caps', reason: 'Excessive capital letters' };
  }
  if (rules.mentions.enabled && (message.mentions.users.size + message.mentions.roles.size) > rules.mentions.max)
    return { rule: 'mentions', reason: 'Mass mentioning' };
  if (rules.emojis.enabled && (content.match(EMOJI_RE)?.length ?? 0) > rules.emojis.max)
    return { rule: 'emojis', reason: 'Too many emojis' };
  if (rules.badwords.enabled && rules.badwords.words.length) {
    const lower = content.toLowerCase();
    if (rules.badwords.words.some(w => lower.includes(w))) return { rule: 'badwords', reason: 'Using a blocked word' };
  }
  return null;
}

async function punish(message, rule, hit) {
  const guild = message.guild, member = message.member, me = guild.members.me;
  const canAct = me.roles.highest.comparePositionTo(member.roles.highest) > 0 && member.id !== guild.ownerId;
  const reason = `Automod: ${hit.reason}`;
  let done = 'deleted message';

  if (rule.deleteMessage) await message.delete().catch(() => {});
  else done = 'logged';

  if (canAct && rule.punishment !== 'none') {
    try {
      if (rule.punishment === 'warn') {
        await Warning.create({ guildId: guild.id, userId: member.id, moderatorId: me.id, reason, type: 'warn' });
        done += ' + warned';
      } else if (rule.punishment === 'mute') {
        const conf = await getConfig(guild.id);
        const role = conf.muteRoleId && guild.roles.cache.get(conf.muteRoleId);
        if (role) {
          await member.roles.add(role, reason);
          await Warning.create({ guildId: guild.id, userId: member.id, moderatorId: me.id, reason, type: 'mute', expiresAt: new Date(Date.now() + rule.muteMinutes * 60_000), active: true });
          done += ` + muted ${rule.muteMinutes}m`;
        }
      } else if (rule.punishment === 'kick' && member.kickable) { await member.kick(reason); done += ' + kicked'; }
      else if (rule.punishment === 'ban' && member.bannable)    { await member.ban({ reason, deleteMessageSeconds: 60 }); done += ' + banned'; }
    } catch (err) { logger.error('[Automod] punishment failed', err); }
  }

  const notice = await message.channel.send({ content: `<@${member.id}>, ${hit.reason.toLowerCase()} is not allowed here.`, allowedMentions: { users: [member.id] } }).catch(() => null);
  if (notice) setTimeout(() => notice.delete().catch(() => {}), 6000);

  await modLog.sendLog(guild, new EmbedBuilder().setColor(0xfaa61a).setTitle(`${E.dash_automod} Automod`)
    .addFields(
      { name: 'User', value: `<@${member.id}> (\`${member.user.tag}\`)`, inline: true },
      { name: 'Rule', value: hit.rule, inline: true },
      { name: 'Action', value: done, inline: true },
      { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
      { name: 'Content', value: (message.content || '[none]').slice(0, 500) || '[none]', inline: false },
    ).setTimestamp(), 'automod');
}

async function handle(message) {
  try {
    if (!message.guild || message.author.bot || !message.member) return false;
    const conf = await getConfig(message.guild.id);
    if (!conf.modules.automod) return false;
    if (exempt(message, conf.automod, conf.managerRoleIds)) return false;
    const hit = detect(message, conf.automod.rules);
    if (!hit) return false;
    await punish(message, conf.automod.rules[hit.rule], hit);
    return true;               // message was handled (and usually deleted)
  } catch (err) {
    logger.error('[Automod] error', err);
    return false;
  }
}

module.exports = { handle };
