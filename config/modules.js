// ─────────────────────────────────────────────────────────────────────────────
//   config/modules.js — Dyno-style module registry, defaults and sanitizers
//   Everything the dashboard can edit is validated HERE, server-side.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const SNOWFLAKE = /^\d{17,20}$/;

// category folder (commands/<folder>) -> module key
const FOLDER_MODULE = { moderation: 'moderation', ticket: 'tickets', xp: 'leveling', giveaway: 'giveaways', messages: 'msgcounter' };

const MODULES = {
  moderation: { name: 'Moderation', icon: '🔨', desc: 'Warn, mute, kick, ban and mod logs.',            defaultOn: true  },
  automod:    { name: 'Automod',    icon: '🤖', desc: 'Spam, invites, links, caps, mentions, bad words.', defaultOn: false },
  autoroles:  { name: 'Autoroles',  icon: '🏷️', desc: 'Give roles to new members, instantly or delayed.', defaultOn: false },
  antiraid:   { name: 'Anti-Raid',   icon: '🚨', desc: 'Stop join floods and brand-new accounts.',          defaultOn: false },
  autoresponder: { name: 'Auto Responder', icon: '📨', desc: 'Reply automatically when a message matches a trigger.', defaultOn: false },
  customcmds: { name: 'Custom Commands', icon: '✨', desc: 'Make your own prefix commands with custom replies.', defaultOn: false },
  welcome:    { name: 'Welcome',    icon: '👋', desc: 'Greet members on join and say goodbye on leave.',  defaultOn: false },
  logging:    { name: 'Logging',    icon: '📜', desc: 'Per-event log channels for everything that happens.', defaultOn: true },
  tickets:    { name: 'Tickets',    icon: '🎫', desc: 'Private support channels with a custom panel.',    defaultOn: true  },
  leveling:   { name: 'Leveling',   icon: '⭐', desc: 'XP, ranks and role rewards.',                       defaultOn: true  },
  msgcounter: { name: 'Message Counter', icon: '💬', desc: 'Minimum 3-word message counter with daily & all-time boards.', defaultOn: true  },
  giveaways:  { name: 'Giveaways',  icon: '🎉', desc: 'Run giveaways with bonus entries.',                 defaultOn: true  },
};

// ── helpers ───────────────────────────────────────────────────────────────────
const bool  = (v, d = false) => (typeof v === 'boolean' ? v : d);
const int   = (v, d, min, max) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const str   = (v, max, d = '') => (typeof v === 'string' ? v.trim().slice(0, max) : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const id    = v => (typeof v === 'string' && SNOWFLAKE.test(v) ? v : null);
const ids   = (v, max = 25) => [...new Set((Array.isArray(v) ? v : []).map(String).filter(x => SNOWFLAKE.test(x)))].slice(0, max);
const words = (v, max, each = 40) => [...new Set((Array.isArray(v) ? v : []).map(w => String(w).trim().toLowerCase().slice(0, each)).filter(Boolean))].slice(0, max);

const PUNISH = ['none', 'warn', 'mute', 'kick', 'ban'];

// ── shared embed options (colour + image) ─────────────────────────────────────
const hex = v => (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v.trim()) ? '#' + v.trim().replace('#', '').toLowerCase() : null);
const httpsUrl = v => { try { const s = String(v ?? '').trim(); if (!s || s.length > 500) return null; const u = new URL(s); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
/** {embed, color, title, imageUrl, thumbnailUrl, footer} — used by custom commands, auto responder, welcome… */
const embedOpts = (c = {}) => ({ embed: bool(c.embed), color: hex(c.color), title: str(c.title, 200), imageUrl: httpsUrl(c.imageUrl), thumbnailUrl: httpsUrl(c.thumbnailUrl), footer: str(c.footer, 200) });
const MATCH = ['contains', 'exact', 'startswith', 'word'];

// ── Defaults ──────────────────────────────────────────────────────────────────
const DEFAULTS = {
  moderation: { requireReason: false, dmOnAction: true, protectedRoleIds: [] },
  automod: {
    ignoredRoleIds: [], ignoredChannelIds: [],
    rules: {
      spam:     { enabled: false, messages: 5, seconds: 5, punishment: 'mute', muteMinutes: 10, deleteMessage: true },
      invites:  { enabled: false, punishment: 'warn', muteMinutes: 10, deleteMessage: true, allowedGuildIds: [] },
      links:    { enabled: false, punishment: 'none', muteMinutes: 10, deleteMessage: true, whitelist: [] },
      caps:     { enabled: false, minLength: 12, percent: 70, punishment: 'none', muteMinutes: 10, deleteMessage: true },
      mentions: { enabled: false, max: 5, punishment: 'mute', muteMinutes: 10, deleteMessage: true },
      emojis:   { enabled: false, max: 10, punishment: 'none', muteMinutes: 10, deleteMessage: true },
      badwords: { enabled: false, words: [], punishment: 'warn', muteMinutes: 10, deleteMessage: true },
    },
  },
  antiraid: {
    rate:       { enabled: true,  joins: 6, seconds: 10, action: 'alert', raidMinutes: 5 },
    accountAge: { enabled: false, days: 3, action: 'kick' },
    noAvatar:   { enabled: false, action: 'kick' },
    alertChannelId: null,
  },
  customcmds: { commands: [] },                                   // [{ name, response, embed, color, imageUrl … }]
  autoresponder: { ignoredRoleIds: [], ignoredChannelIds: [], rules: [] },   // rules: [{ trigger, match, response, cooldown, channelIds, embed, color … }]
  autoroles: { roles: [], botRoleIds: [] },                      // roles: [{ roleId, delayMinutes }]
  welcome: {
    joinEnabled: true, joinChannelId: null, joinMessage: 'Welcome {user} to **{server}**! You are member #{membercount}.', joinEmbed: true,
    joinColor: null, joinTitle: '', joinImageUrl: null, joinThumbnailUrl: null, joinFooter: '', joinShowAvatar: true,
    dmEnabled: false, dmMessage: 'Welcome to **{server}**, {username}!', dmEmbed: false, dmColor: null, dmTitle: '', dmImageUrl: null,
    leaveEnabled: false, leaveChannelId: null, leaveMessage: '**{tag}** has left the server.', leaveEmbed: false, leaveColor: null, leaveTitle: '', leaveImageUrl: null,
  },
  logging: { defaultChannelId: null, events: {} },               // events: { key: { enabled, channelId } }
};

const LOG_EVENTS = {
  modAction:     'Moderation actions (ban, kick, mute, warn…)',
  automod:       'Automod actions',
  memberJoin:    'Member joined',
  memberLeave:   'Member left',
  memberRoles:   'Member roles changed',
  messageDelete: 'Message deleted',
  messageEdit:   'Message edited',
  channelCreate: 'Channel created',
  channelDelete: 'Channel deleted',
  roleCreate:    'Role created',
  roleDelete:    'Role deleted',
  memberBan:     'Member banned',
  memberUnban:   'Member unbanned',
  antiraid:      'Anti-raid alerts',
};

// ── Sanitizers (one per section) ──────────────────────────────────────────────
function sanitizeRule(key, r, base) {
  const out = { enabled: bool(r.enabled), punishment: oneOf(r.punishment, PUNISH, base.punishment),
                muteMinutes: int(r.muteMinutes, base.muteMinutes, 1, 40320), deleteMessage: bool(r.deleteMessage, true) };
  switch (key) {
    case 'spam':     out.messages = int(r.messages, base.messages, 2, 30); out.seconds = int(r.seconds, base.seconds, 1, 60); break;
    case 'invites':  out.allowedGuildIds = ids(r.allowedGuildIds, 25); break;
    case 'links':    out.whitelist = words(r.whitelist, 50, 80); break;
    case 'caps':     out.minLength = int(r.minLength, base.minLength, 5, 200); out.percent = int(r.percent, base.percent, 30, 100); break;
    case 'mentions': out.max = int(r.max, base.max, 1, 50); break;
    case 'emojis':   out.max = int(r.max, base.max, 1, 50); break;
    case 'badwords': out.words = words(r.words, 200); break;
  }
  return out;
}

// New log types are opt-in so existing servers do not suddenly get noisy log channels
const LOG_OPT_IN = ['automod', 'channelCreate', 'channelDelete', 'roleCreate', 'roleDelete', 'memberBan', 'memberUnban'];

const SANITIZE = {
  moderation: d => ({ requireReason: bool(d.requireReason), dmOnAction: bool(d.dmOnAction, true), protectedRoleIds: ids(d.protectedRoleIds) }),

  automod: d => {
    const rules = {};
    for (const [k, base] of Object.entries(DEFAULTS.automod.rules)) rules[k] = sanitizeRule(k, d.rules?.[k] ?? {}, base);
    return { ignoredRoleIds: ids(d.ignoredRoleIds), ignoredChannelIds: ids(d.ignoredChannelIds, 50), rules };
  },

  antiraid: d => {
    const A = ['alert', 'kick', 'ban'], B = ['kick', 'ban'];
    return {
      rate: { enabled: bool(d.rate?.enabled, true), joins: int(d.rate?.joins, 6, 2, 50), seconds: int(d.rate?.seconds, 10, 2, 120),
              action: oneOf(d.rate?.action, A, 'alert'), raidMinutes: int(d.rate?.raidMinutes, 5, 1, 120) },
      accountAge: { enabled: bool(d.accountAge?.enabled), days: int(d.accountAge?.days, 3, 1, 365), action: oneOf(d.accountAge?.action, B, 'kick') },
      noAvatar:   { enabled: bool(d.noAvatar?.enabled), action: oneOf(d.noAvatar?.action, B, 'kick') },
      alertChannelId: id(d.alertChannelId),
    };
  },

  customcmds: d => {
    const seen = new Set(), commands = [];
    for (const c of (Array.isArray(d.commands) ? d.commands : [])) {
      const name = String(c?.name ?? '').toLowerCase().replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9_-]/g, '').slice(0, 20);
      const response = str(c?.response, 1500);
      if (!name || !response || seen.has(name)) continue;
      seen.add(name); commands.push({ name, response, ...embedOpts(c) });
      if (commands.length >= 50) break;
    }
    return { commands };
  },

  autoroles: d => ({
    roles: (Array.isArray(d.roles) ? d.roles : []).map(r => ({ roleId: id(r?.roleId), delayMinutes: int(r?.delayMinutes, 0, 0, 10080) }))
            .filter(r => r.roleId).slice(0, 10),
    botRoleIds: ids(d.botRoleIds, 10),
  }),

  welcome: d => ({
    joinEnabled: bool(d.joinEnabled, true), joinChannelId: id(d.joinChannelId), joinMessage: str(d.joinMessage, 1500, DEFAULTS.welcome.joinMessage), joinEmbed: bool(d.joinEmbed, true),
    joinColor: hex(d.joinColor), joinTitle: str(d.joinTitle, 200), joinImageUrl: httpsUrl(d.joinImageUrl), joinThumbnailUrl: httpsUrl(d.joinThumbnailUrl), joinFooter: str(d.joinFooter, 200), joinShowAvatar: bool(d.joinShowAvatar, true),
    dmEnabled: bool(d.dmEnabled), dmMessage: str(d.dmMessage, 1500, DEFAULTS.welcome.dmMessage), dmEmbed: bool(d.dmEmbed), dmColor: hex(d.dmColor), dmTitle: str(d.dmTitle, 200), dmImageUrl: httpsUrl(d.dmImageUrl),
    leaveEnabled: bool(d.leaveEnabled), leaveChannelId: id(d.leaveChannelId), leaveMessage: str(d.leaveMessage, 1500, DEFAULTS.welcome.leaveMessage), leaveEmbed: bool(d.leaveEmbed), leaveColor: hex(d.leaveColor), leaveTitle: str(d.leaveTitle, 200), leaveImageUrl: httpsUrl(d.leaveImageUrl),
  }),

  autoresponder: d => {
    const rules = [];
    for (const r of (Array.isArray(d.rules) ? d.rules : [])) {
      const trigger = str(r?.trigger, 100), response = str(r?.response, 1500);
      if (!trigger || !response) continue;
      rules.push({ trigger, match: oneOf(r.match, MATCH, 'contains'), response, cooldown: int(r.cooldown, 10, 0, 3600), channelIds: ids(r.channelIds, 10), ...embedOpts(r) });
      if (rules.length >= 50) break;
    }
    return { ignoredRoleIds: ids(d.ignoredRoleIds), ignoredChannelIds: ids(d.ignoredChannelIds, 50), rules };
  },

  logging: d => {
    const events = {};
    for (const key of Object.keys(LOG_EVENTS)) {
      const e = d.events?.[key];
      if (e) events[key] = { enabled: bool(e.enabled, true), channelId: id(e.channelId) };
    }
    return { defaultChannelId: id(d.defaultChannelId), events };
  },
};

const clone = o => JSON.parse(JSON.stringify(o));
function mergeDefaults(section, stored) {
  if (!SANITIZE[section]) return clone(DEFAULTS[section] ?? {});
  // sanitize(stored over defaults) guarantees a complete, valid shape
  const base = clone(DEFAULTS[section]);
  const merged = { ...base, ...(stored ?? {}) };
  if (section === 'antiraid') for (const k of ['rate', 'accountAge', 'noAvatar']) merged[k] = { ...base[k], ...(stored?.[k] ?? {}) };
  if (section === 'automod') merged.rules = Object.fromEntries(Object.keys(base.rules).map(k => [k, { ...base.rules[k], ...(stored?.rules?.[k] ?? {}) }]));
  return SANITIZE[section](merged);
}

module.exports = { hex, httpsUrl, embedOpts, MATCH, LOG_OPT_IN, MODULES, FOLDER_MODULE, DEFAULTS, LOG_EVENTS, SANITIZE, PUNISH, mergeDefaults, SNOWFLAKE, ids, id };
