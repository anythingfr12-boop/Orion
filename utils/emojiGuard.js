// ─────────────────────────────────────────────────────────────────────────────
//   utils/emojiGuard.js — a bad emoji can never crash a command again
//
//   Discord rejects a whole message if ONE button/menu emoji is invalid or the bot
//   cannot use it (not in the server that owns it, deleted, empty, malformed).
//   This guard makes every setEmoji()/select-option emoji safe:
//     • empty / malformed values are dropped (no more "Expected the value to not be null")
//     • custom emojis the bot cannot access are dropped (no more COMPONENT_INVALID_EMOJI)
//   …and prints WHICH emoji and WHERE it came from, once, so you can fix the config.
//   On startup it also reports every unusable emoji in config.EMOJIS and swaps those
//   for a unicode fallback in message text.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const { ButtonBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder } = require('discord.js');

let client = null, patched = false;
const warned = new Set();
const CUSTOM = /^<(a?):(\w{2,32}):(\d{17,20})>$/;

function parse(e) {
  if (e == null) return null;
  if (typeof e === 'object') return e.id ? { id: String(e.id), name: e.name, animated: !!e.animated } : (e.name ? { name: String(e.name) } : null);
  const s = String(e).trim();
  if (!s) return null;
  const m = CUSTOM.exec(s);
  if (m) return { animated: !!m[1], name: m[2], id: m[3] };
  if (/^<a?:/.test(s) || /^:\w+:$/.test(s)) return null;           // looks custom but malformed
  return { name: s };
}
const known = id => !!(client.emojis.cache.has(id) || client.application?.emojis?.cache?.has(id));
const usable = p => !!p && (!p.id || !client || known(p.id));

function where() {
  const line = (new Error().stack || '').split('\n').find(l => /(commands|events|utils|modules)[\\/]/.test(l) && !/emojiGuard/.test(l));
  return (line || '').trim().replace(/^at\s+/, '');
}
function warn(raw, why) {
  const key = `${why}|${typeof raw === 'object' ? JSON.stringify(raw) : raw}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[EmojiGuard] ignoring emoji ${JSON.stringify(raw)} — ${why}${where() ? `  (used at ${where()})` : ''}`);
}

/** → a safe emoji object, or undefined if it must be left out */
function clean(raw) {
  if (raw == null) return undefined;
  const p = parse(raw);
  if (!p) { warn(raw, 'empty or malformed'); return undefined; }
  if (!usable(p)) { warn(raw, 'this bot cannot use it (not in the server that owns it / deleted)'); return undefined; }
  return p;
}

function patch() {
  if (patched) return; patched = true;

  for (const Cls of [ButtonBuilder, StringSelectMenuOptionBuilder]) {
    const orig = Cls.prototype.setEmoji;
    Cls.prototype.setEmoji = function (emoji) {
      const c = clean(emoji);
      if (!c) { this.__emojiDropped = emoji; return this; }
      return orig.call(this, c);
    };
  }

  // A button needs a label or an emoji — if its emoji was dropped, fall back to a text label
  const origJSON = ButtonBuilder.prototype.toJSON;
  ButtonBuilder.prototype.toJSON = function (...a) {
    if (this.__emojiDropped !== undefined && !this.data.label && !this.data.emoji) {
      const raw = this.__emojiDropped, nm = typeof raw === 'string' ? (CUSTOM.exec(raw)?.[2] ?? '') : (raw?.name ?? '');
      this.data.label = nm.replace(/_/g, ' ').trim() || '•';
    }
    return origJSON.apply(this, a);
  };

  // Select menus created from plain objects ({ label, value, emoji })
  for (const fn of ['addOptions', 'setOptions']) {
    const orig = StringSelectMenuBuilder.prototype[fn];
    StringSelectMenuBuilder.prototype[fn] = function (...opts) {
      const fix = o => (o && !(o instanceof StringSelectMenuOptionBuilder) && typeof o === 'object' && 'emoji' in o)
        ? { ...o, emoji: clean(o.emoji) } : o;
      return orig.call(this, ...opts.map(o => (Array.isArray(o) ? o.map(fix) : fix(o))));
    };
  }
}

// ── startup report + unicode fallback for message text ────────────────────────
const FALLBACKS = [
  [/error|cross|fail|^no$|deny/i, '❌'], [/success|^ok$|^yes$|check|pass/i, '✅'], [/warn/i, '⚠️'], [/lock/i, '🔒'], [/ban/i, '🔨'], [/kick/i, '👢'],
  [/mute/i, '🔇'], [/clock|time|expired/i, '⏳'], [/trophy|rank|crown/i, '🏆'], [/gift|giveaway|party/i, '🎉'], [/ticket/i, '🎫'], [/role/i, '🏷️'],
  [/channel|voice|category/i, '💬'], [/message|msg/i, '💬'], [/robot|bot/i, '🤖'], [/link/i, '🔗'], [/shield|mod/i, '🛡️'], [/info|help/i, 'ℹ️'],
  [/online/i, '🟢'], [/load|refresh/i, '🔄'], [/owner|key/i, '🔑'], [/delete|trash/i, '🗑️'], [/nuke/i, '💥'], [/star|level/i, '⭐'], [/fire/i, '🔥'],
];
const fallbackFor = key => (FALLBACKS.find(([re]) => re.test(key)) ?? [null, '▫️'])[1];

async function init(c) {
  client = c;
  try { await client.application.emojis.fetch(); } catch { /* older discord.js or no permission */ }
  const E = require('../config/config').EMOJIS, broken = [];
  for (const [key, val] of Object.entries(E)) {
    const m = CUSTOM.exec(String(val).trim());
    if (m && !known(m[3])) { broken.push(key); E[key] = fallbackFor(key); }       // plain text would show ":name:" otherwise
    else if (!String(val).trim()) { broken.push(key); E[key] = fallbackFor(key); }
  }
  if (broken.length) {
    console.warn(`[EmojiGuard] ${broken.length} emoji(s) in config/config.js cannot be used by this bot and were replaced with plain emojis:\n  ${broken.join(', ')}\n` +
      '  Fix: add this bot to the server that owns them, or run  npm run emojis:migrate  to copy them to the bot as Application Emojis.');
  } else console.log('[EmojiGuard] all custom emojis in config are usable ✔');
  return broken;
}
module.exports = { patch, init, clean, parse, fallbackFor };
