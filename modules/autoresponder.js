// ─────────────────────────────────────────────────────────────────────────────
//   modules/autoresponder.js — "when someone says X, reply with Y"
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const { getConfig } = require('../utils/guildConfig');
const { fill } = require('../utils/template');
const { buildMessage } = require('../utils/messageBuilder');
const logger = require('../utils/logger');

const last = new Map();                              // `${guild}:${rule}:${channel}` -> timestamp
setInterval(() => { const cut = Date.now() - 3_700_000; for (const [k, t] of last) if (t < cut) last.delete(k); }, 600_000).unref();
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matches(rule, content) {
  const c = content.toLowerCase(), t = rule.trigger.toLowerCase();
  switch (rule.match) {
    case 'exact':      return c.trim() === t;
    case 'startswith': return c.startsWith(t);
    case 'word':       return new RegExp(`(?<![\\p{L}\\p{N}_])${escRe(t)}(?![\\p{L}\\p{N}_])`, 'iu').test(content);
    default:           return c.includes(t);
  }
}

async function handle(message) {
  try {
    if (!message.guild || message.author.bot || !message.content || !message.member) return;
    const conf = await getConfig(message.guild.id);
    if (!conf.modules.autoresponder) return;
    const a = conf.autoresponder;
    if (a.ignoredChannelIds.includes(message.channelId)) return;
    if (message.member.roles.cache.some(r => a.ignoredRoleIds.includes(r.id))) return;

    for (let i = 0; i < a.rules.length; i++) {
      const rule = a.rules[i];
      if (rule.channelIds.length && !rule.channelIds.includes(message.channelId)) continue;
      if (!matches(rule, message.content)) continue;

      const key = `${message.guild.id}:${i}:${message.channelId}`, now = Date.now();
      if (rule.cooldown && now - (last.get(key) ?? 0) < rule.cooldown * 1000) return;
      last.set(key, now);

      const f = s => fill(s, message.member).replace(/\{channel\}/gi, `<#${message.channelId}>`);
      const payload = buildMessage(rule, f(rule.response), f, { mentionUserId: message.author.id });
      payload.allowedMentions.repliedUser = false;
      await message.reply({ ...payload, failIfNotExists: false }).catch(() => message.channel.send(payload).catch(() => {}));
      return;                                          // one auto-reply per message
    }
  } catch (err) { logger.error('[AutoResponder] error', err); }
}
module.exports = { handle };
