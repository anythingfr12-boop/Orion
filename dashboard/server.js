// ─────────────────────────────────────────────────────────────────────────────
//   dashboard/server.js — web dashboard
//   Two ways in:
//     1. "Login with Discord"  → needs Manage Server / Administrator / a Manager role
//     2. Owner-issued access key (User ID + password, see /access) → scoped, expiring, instantly revocable
//   Runs inside the bot process and reads live data from the discord.js cache.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const express = require('express');
const crypto  = require('crypto');
const path    = require('path');
const { PermissionsBitField, ChannelType } = require('discord.js');

const Guild     = require('../models/Guild');
const DashLog   = require('../models/DashLog');
const AccessKey = require('../models/AccessKey');
const { TicketPanel } = require('../models/Ticket');
const { ACTIONS, CATEGORIES } = require('../config/actions');
const { MODULES, SANITIZE, LOG_EVENTS, LOG_OPT_IN, PUNISH, SNOWFLAKE } = require('../config/modules');
const E = require('../config/config').EMOJIS;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   // safe lookups (no __proto__ tricks)
const { invalidatePermCache } = require('../utils/permissions');
const { getConfig, invalidateConfig } = require('../utils/guildConfig');
const { getTypes, slugKey, postPanel, validEmoji, MAX_TYPES } = require('../utils/ticketPanel');
const accessKeys = require('../utils/accessKeys');
const { sessions, newSid, closeStreams } = require('./sessions');
const bus = require('./bus');
const guildSync = require('../utils/guildSync');
const links = require('../utils/links');
const fs = require('fs');
const logger = require('../utils/logger');

const DISCORD_API  = 'https://discord.com/api/v10';
const SESSION_TTL  = 7 * 24 * 3600 * 1000;      // Discord-login sessions
const KEY_ABS_TTL  = 8 * 3600 * 1000;           // access-key sessions: hard cap 8h…
const KEY_IDLE_TTL = 30 * 60 * 1000;            // …and 30 min idle timeout
const MAX_FAILS    = 5;
const LOCK_MS      = 15 * 60 * 1000;

function startDashboard(client) {
  const { CLIENT_ID, CLIENT_SECRET, DASHBOARD_URL } = process.env;
  const PORT = Number(process.env.PORT || process.env.DASHBOARD_PORT || 3000);
  if (!DASHBOARD_URL || (!CLIENT_SECRET && !process.env.ALLOW_KEY_ONLY)) {
    logger.warn('[Dashboard] CLIENT_SECRET / DASHBOARD_URL not set — dashboard disabled.');
    return null;
  }
  const baseUrl  = DASHBOARD_URL.replace(/\/+$/, '');
  const origin   = new URL(baseUrl).origin;
  const secure   = baseUrl.startsWith('https://');
  const local    = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(baseUrl);
  const keyLoginAllowed = secure || local;      // never accept passwords over plain HTTP on a public host
  const redirect = `${baseUrl}/callback`;
  const COOKIE   = secure ? '__Host-sid' : 'sid';
  const states   = new Map();
  const loginHits = new Map();                  // ip -> timestamps (key-login rate limit)
  const failMap   = new Map();                  // `${ip}|${userId}` -> { n, until, at }  (wrong-password throttle)
  const notified  = new Map();                  // userId -> next time we may DM the owner about failures

  const rand = (n = 32) => crypto.randomBytes(n).toString('hex');
  const sha  = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);

  function cookies(req) {
    const out = {};
    for (const part of (req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }
  function setCookie(res, value, maxAgeMs) {
    res.append('Set-Cookie', `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}; Max-Age=${Math.floor(maxAgeMs / 1000)}`);
  }
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of states) if (v < now) states.delete(k);
    for (const [k, v] of loginHits) { const f = v.filter(t => now - t < LOCK_MS); f.length ? loginHits.set(k, f) : loginHits.delete(k); }
    for (const [k, v] of failMap) if (v.until < now && v.at < now - LOCK_MS) failMap.delete(k);
    for (const [k, v] of pageHits) { const f = v.filter(t => now - t < 60_000); f.length ? pageHits.set(k, f) : pageHits.delete(k); }
    for (const [k, v] of notified) if (v < now) notified.delete(k);
  }, 300_000).unref();

  const app = express();
  app.disable('x-powered-by');
  // This server only speaks plain HTTP, so an https:// DASHBOARD_URL means a TLS-terminating proxy is in front of it.
  // Trust exactly one hop so rate limits / IP binding use the real client IP (override with TRUST_PROXY).
  const tp = process.env.TRUST_PROXY ?? (secure ? '1' : '');
  if (tp && tp !== '0' && tp !== 'false') app.set('trust proxy', Number(tp) || tp);
  app.use(express.json({ limit: '300kb' }));
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
      'Cache-Control': req.path.startsWith('/api') ? 'no-store' : 'no-cache',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    if (secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  const sameOrigin = req => {
    if (req.headers['x-requested-with'] !== 'dashboard') return false;
    const o = req.headers.origin;
    return !o || o === origin;
  };

  // ── Discord OAuth ─────────────────────────────────────────────────────────
  app.get('/healthz', (req, res) => res.type('text').send('ok'));   // for uptime pingers; reveals nothing

  const pageHits = new Map();
  const tooFast = (req, max) => {                    // tiny per-IP limiter for the OAuth entry points
    const ip = req.ip || 'x', now = Date.now(), arr = (pageHits.get(ip) ?? []).filter(t => now - t < 60_000);
    arr.push(now); pageHits.set(ip, arr); return arr.length > max;
  };
  app.get('/login', (req, res) => {
    if (!CLIENT_SECRET) return res.status(404).send('Discord login is not configured.');
    if (tooFast(req, 20) || states.size > 5000) return res.status(429).send('Too many requests. Try again in a minute.');
    const state = rand(16);
    states.set(state, Date.now() + 600_000);
    const url = new URL(`${DISCORD_API}/oauth2/authorize`);
    url.search = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: 'identify guilds', state, prompt: 'none' }).toString();
    res.redirect(url.toString());
  });

  app.get('/callback', async (req, res) => {
    try {
      const { code, state } = req.query;
      if (!code || !state || !states.has(state)) return res.status(400).send('Invalid or expired login. <a href="/login">Try again</a>');
      states.delete(state);
      const tokenRes = await fetch(`${DISCORD_API}/oauth2/token`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'authorization_code', code: String(code), redirect_uri: redirect }),
      });
      if (!tokenRes.ok) throw new Error(`token exchange failed (${tokenRes.status})`);
      const { access_token } = await tokenRes.json();
      const headers = { Authorization: `Bearer ${access_token}` };
      const [user, guilds] = await Promise.all([
        fetch(`${DISCORD_API}/users/@me`, { headers }).then(r => r.json()),
        fetch(`${DISCORD_API}/users/@me/guilds`, { headers }).then(r => r.json()),
      ]);
      if (!user?.id || !Array.isArray(guilds)) throw new Error('bad profile response');
      const sid = newSid();
      sessions.set(sid, {
        type: 'discord', user: { id: user.id, username: user.global_name || user.username, avatar: user.avatar },
        guildIds: guilds.map(g => g.id), expires: Date.now() + SESSION_TTL, hits: [],
      });
      setCookie(res, sid, SESSION_TTL);
      res.redirect('/');
    } catch (err) {
      logger.error('[Dashboard] OAuth callback failed', err);
      res.status(500).send('Login failed. <a href="/login">Try again</a>');
    }
  });

  app.post('/logout', (req, res) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Bad origin' });
    const sid = cookies(req)[COOKIE];
    if (sid) sessions.delete(sid);
    setCookie(res, '', 0);
    res.json({ ok: true });
  });

  // ── Access-key login (owner-issued User ID + password) ────────────────────
  async function notifyOwner(key, text) {
    try { const u = await client.users.fetch(key.grantedBy); await u.send(text); } catch { /* DMs closed */ }
  }

  app.post('/auth/key', async (req, res) => {
    const fail = (code = 401, msg = 'Invalid credentials') => res.status(code).json({ error: msg });
    try {
      if (!sameOrigin(req)) return fail(403, 'Bad origin');
      if (!keyLoginAllowed) return fail(403, 'Access-key login requires HTTPS');

      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const hits = (loginHits.get(ip) ?? []).filter(t => Date.now() - t < LOCK_MS);
      if (hits.length >= 10) return fail(429, 'Too many attempts. Try again later.');
      hits.push(Date.now()); loginHits.set(ip, hits);

      const userId = String(req.body?.userId ?? '').trim();
      const password = String(req.body?.password ?? '');
      if (!SNOWFLAKE.test(userId) || password.length < 8 || password.length > 64) { await accessKeys.dummyVerify(password); return fail(); }

      // Throttle per (IP, user): an attacker can only block THEMSELVES, never the real key holder
      const pair = `${ip}|${userId}`, pf = failMap.get(pair) ?? { n: 0, until: 0, at: 0 };
      if (pf.until > Date.now()) return fail(429, 'Too many attempts. Try again later.');

      const key = await AccessKey.findOne({ userId, revoked: false, expiresAt: { $gt: new Date() } });
      if (!key) { await accessKeys.dummyVerify(password); return fail(); }

      const ok = await accessKeys.verifyPassword(password, key.salt, key.hash);
      if (!ok) {
        pf.n += 1; pf.at = Date.now();
        if (pf.n >= MAX_FAILS) {
          pf.n = 0; pf.until = Date.now() + LOCK_MS;
          if (!(notified.get(userId) > Date.now())) {
            notified.set(userId, Date.now() + LOCK_MS);
            notifyOwner(key, `${E.dash_lock} ${MAX_FAILS} wrong dashboard passwords for <@${userId}>'s key from IP \`${ip}\` — that IP is blocked for 15 min. (The key itself still works.)`);
          }
        }
        failMap.set(pair, pf);
        return fail();
      }

      failMap.delete(pair);
      key.loginCount += 1; key.lastLoginAt = new Date(); key.lastLoginIp = ip;
      await key.save();
      const dUser = await client.users.fetch(userId).catch(() => null);
      const sid = newSid(), now = Date.now();
      sessions.set(sid, {
        type: 'key', keyId: String(key._id), user: { id: userId, username: dUser?.username ?? userId, avatar: dUser?.avatar ?? null },
        expires: Math.min(key.expiresAt.getTime(), now + KEY_ABS_TTL), lastSeen: now, hits: [],
        ip, ua: sha(req.headers['user-agent']),
      });
      setCookie(res, sid, KEY_ABS_TTL);
      notifyOwner(key, `${E.dash_key} Dashboard access key for <@${userId}> was used to log in (IP \`${ip}\`).`);
      res.json({ ok: true });
    } catch (err) {
      logger.error('[Dashboard] key login error', err);
      fail(err.message === 'busy' ? 503 : 500, err.message === 'busy' ? 'Server busy, try again' : 'Internal error');
    }
  });

  // ── API guard ─────────────────────────────────────────────────────────────
  const api = express.Router();
  api.use(async (req, res, next) => {
    const sid  = cookies(req)[COOKIE];
    const sess = sid && sessions.get(sid);
    const now  = Date.now();
    if (!sess || sess.expires < now) { if (sid) sessions.delete(sid); return res.status(401).json({ error: 'Not logged in' }); }

    if (sess.type === 'key') {
      // Re-validate against the DB on EVERY request → revocation is instant
      const key = await AccessKey.findById(sess.keyId).lean();
      const live = key && !key.revoked && key.expiresAt > new Date();
      const bound = sess.ua === sha(req.headers['user-agent']) && (process.env.ACCESS_BIND_IP === 'false' || sess.ip === (req.ip || req.socket.remoteAddress));
      if (!live || !bound || now - sess.lastSeen > KEY_IDLE_TTL) {
        sessions.delete(sid);
        return res.status(401).json({ error: live ? 'Session ended' : 'Access revoked' });
      }
      sess.lastSeen = now; sess.key = key;
    }
    sess.hits = sess.hits.filter(t => now - t < 60_000);
    if (sess.hits.push(now) > 150) return res.status(429).json({ error: 'Slow down' });
    if (req.method !== 'GET' && !sameOrigin(req)) return res.status(403).json({ error: 'Bad origin' });
    req.session = sess;
    req.tab = String(req.headers['x-tab-id'] || '').slice(0, 32) || null;
    next();
  });

  const isManagerLevel = (guild, member, mgrRoles) => member && (
    guild.ownerId === member.id ||
    member.permissions.has(PermissionsBitField.Flags.Administrator) ||
    member.permissions.has(PermissionsBitField.Flags.ManageGuild) ||
    member.roles.cache.some(r => mgrRoles.includes(r.id)));

  /** Resolve what this session may do in a guild. */
  async function accessFor(sess, guild) {
    if (sess.type === 'key') {
      const scope = sess.key.guildIds;
      return (!scope.length || scope.includes(guild.id)) ? { ok: true, canEditManagers: false } : { ok: false };
    }
    const member = await guild.members.fetch(sess.user.id).catch(() => null);
    const conf = await getConfig(guild.id);
    if (!isManagerLevel(guild, member, conf.managerRoleIds)) return { ok: false };
    return { ok: true, canEditManagers: guild.ownerId === member.id || member.permissions.has(PermissionsBitField.Flags.Administrator) };
  }

  async function requireGuildAdmin(req, res, next) {
    if (!SNOWFLAKE.test(req.params.id)) return res.status(400).json({ error: 'Bad guild id' });
    const guild = client.guilds.cache.get(req.params.id);
    if (!guild) return res.status(404).json({ error: 'Bot is not in that server' });
    const acc = await accessFor(req.session, guild);
    if (!acc.ok) return res.status(403).json({ error: 'You do not have access to that server' });
    req.guild = guild; req.access = acc;
    next();
  }
  const wrap = fn => (req, res) => fn(req, res).catch(err => {
    logger.error('[Dashboard] API error', err);
    res.status(500).json({ error: 'Internal error' });
  });
  const actor = req => req.session.type === 'key' ? `🔑 ${req.session.user.username} (access key)` : req.session.user.username;
  const logActivity = (req, action) => DashLog.create({ guildId: req.guild.id, actor: actor(req), actorId: req.session.user.id, action }).catch(() => {});

  const bad = (res, msg) => res.status(400).json({ error: msg });
  const roleOk    = (guild, id) => id === guild.id || guild.roles.cache.has(id);
  const chanOk    = (guild, id) => guild.channels.cache.has(id);

  /** Reject any role/channel id that does not exist in this guild. */
  function checkRefs(guild, node, path = '') {
    if (Array.isArray(node)) { for (const v of node) { const r = checkRefs(guild, v, path); if (r) return r; } return null; }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (/^roleId$|RoleIds?$/.test(k)) for (const id of [].concat(v ?? [])) if (id && !roleOk(guild, id)) return `Unknown role (${path}${k})`;
        if (/ChannelIds?$/.test(k))       for (const id of [].concat(v ?? [])) if (id && !chanOk(guild, id)) return `Unknown channel (${path}${k})`;
        const r = checkRefs(guild, v, `${path}${k}.`); if (r) return r;
      }
    }
    return null;
  }

  // ── Routes ────────────────────────────────────────────────────────────────
  api.get('/me', wrap(async (req, res) => {
    const sess = req.session, out = [];
    const candidates = sess.type === 'key'
      ? (sess.key.guildIds.length ? sess.key.guildIds : [...client.guilds.cache.keys()])
      : sess.guildIds;
    for (const gid of candidates) {
      const guild = client.guilds.cache.get(gid);
      if (guild && (await accessFor(sess, guild)).ok) out.push({ id: guild.id, name: guild.name, icon: guild.iconURL({ size: 128 }), members: guild.memberCount });
    }
    res.json({
      user: sess.user, via: sess.type, guilds: out,
      inviteUrl: links.inviteUrl(CLIENT_ID),
      keyExpires: sess.type === 'key' ? sess.key.expiresAt : null,
    });
  }));

  api.get('/guilds/:id', requireGuildAdmin, wrap(async (req, res) => {
    const guild = req.guild;
    const [g, panel, conf, activity] = await Promise.all([
      Guild.findOne({ guildId: guild.id }).lean(),
      TicketPanel.findOne({ guildId: guild.id }).lean(),
      getConfig(guild.id),
      DashLog.find({ guildId: guild.id }).sort({ at: -1 }).limit(15).lean(),
    ]);
    const roles = [...guild.roles.cache.values()].sort((a, b) => b.position - a.position)
      .map(r => ({ id: r.id, name: r.name, color: r.hexColor, position: r.position, managed: r.managed, everyone: r.id === guild.id }));
    const channels = [...guild.channels.cache.values()]
      .filter(c => [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildCategory].includes(c.type))
      .sort((a, b) => a.rawPosition - b.rawPosition)
      .map(c => ({ id: c.id, name: c.name, type: c.type === ChannelType.GuildCategory ? 'category' : 'text' }));
    const commands = [...client.commands.values()].map(c => ({ name: c.data.name, description: c.data.description, category: c.category, gated: !!ACTIONS[c.data.name] }))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

    res.json({
      guild: { id: guild.id, name: guild.name, icon: guild.iconURL({ size: 128 }), members: guild.memberCount, roleCount: guild.roles.cache.size, channelCount: guild.channels.cache.size, nickname: guild.members.me?.nickname ?? '' },
      roles, channels, commands,
      actions: Object.entries(ACTIONS).map(([key, a]) => ({ key, ...a })), categories: CATEGORIES,
      modulesDef: Object.entries(MODULES).map(([key, m]) => ({ key, ...m })),
      logEvents: Object.entries(LOG_EVENTS).map(([key, label]) => ({ key, label, optIn: LOG_OPT_IN.includes(key) })),
      punishments: PUNISH,
      config: {
        modules: conf.modules, moderation: conf.moderation, automod: conf.automod, autoroles: conf.autoroles, antiraid: conf.antiraid, customcmds: conf.customcmds, autoresponder: conf.autoresponder,
        welcome: conf.welcome, logging: conf.logging, commandSettings: conf.commandSettings,
      },
      settings: {
        prefix: g?.prefix ?? process.env.DEFAULT_PREFIX ?? '!', modRoleId: g?.modRoleId ?? null, muteRoleId: g?.muteRoleId ?? null,
        logChannelId: g?.logChannelId ?? null, managerRoleIds: g?.managerRoleIds ?? [], commandPerms: g?.commandPerms ?? {},
        canEditManagers: req.access.canEditManagers,
      },
      giveaways: {
        gwyManagerRoleId: g?.gwyManagerRoleId ?? null, gwyLogChannelId: g?.gwyLogChannelId ?? null, gwyBlacklistRoleId: g?.gwyBlacklistRoleId ?? null,
        gwyBonusEnabled: g?.gwyBonusEnabled ?? true, gwyRoles: (g?.gwyRoles ?? []).map(r => ({ roleId: r.roleId, entries: r.entries ?? 2, label: r.label ?? '' })),
      },
      msgcounter: { msgChannelIds: g?.msgChannelIds ?? [] },
      activity: activity.map(a => ({ actor: a.actor, action: a.action, at: a.at })),
      tickets: {
        panelChannelId: panel?.panelChannelId ?? null, panelPosted: !!panel?.panelMessageId,
        panelTitle: panel?.panelTitle ?? 'Support Center',
        panelDesc: panel?.panelDesc ?? 'Select an option below to open a ticket. Our team will assist you shortly.',
        panelGifUrl: panel?.panelGifUrl ?? '', staffRoleId: panel?.staffRoleId ?? null, adminRoleId: panel?.adminRoleId ?? null,
        categoryId: panel?.categoryId ?? null, logChannelId: panel?.logChannelId ?? null,
        maxPerUser: panel?.maxPerUser ?? 1, mode: panel?.mode ?? 'buttons', panelColor: panel?.panelColor ?? null,
        types: getTypes(panel).map(t => ({ key: t.key, label: t.label, emoji: t.emoji ?? '', style: t.style ?? 'Primary', description: t.description ?? '', welcomeMessage: t.welcomeMessage ?? '', staffRoleId: t.staffRoleId ?? null, categoryId: t.categoryId ?? null })),
        maxTypes: MAX_TYPES,
      },
    });
  }));

  api.get('/guilds/:id/activity', requireGuildAdmin, wrap(async (req, res) => {
    const rows = await DashLog.find({ guildId: req.guild.id }).sort({ at: -1 }).limit(100).lean();
    res.json(rows.map(a => ({ actor: a.actor, action: a.action, at: a.at })));
  }));

  const save = async (req, patch, what) => {
    guildSync.mark(req.guild.id, { by: actor(req), tab: req.tab });
    await Guild.updateOne({ guildId: req.guild.id }, { $set: patch }, { upsert: true });
    invalidateConfig(req.guild.id); invalidatePermCache(req.guild.id);
    await logActivity(req, what);
  };

  // Module toggles
  api.put('/guilds/:id/modules', requireGuildAdmin, wrap(async (req, res) => {
    const input = req.body?.modules;
    if (!input || typeof input !== 'object') return bad(res, 'modules required');
    const patch = {};
    for (const [k, v] of Object.entries(input)) {
      if (!own(MODULES, k)) return bad(res, `Unknown module: ${k}`);
      if (typeof v !== 'boolean') return bad(res, 'Modules must be true/false');
      patch[`modules.${k}`] = v;
    }
    await save(req, patch, `Changed modules: ${Object.entries(input).map(([k, v]) => `${MODULES[k].name} ${v ? 'on' : 'off'}`).join(', ')}`);
    res.json({ ok: true });
  }));

  // Module config sections (moderation, automod, autoroles, welcome, logging)
  api.put('/guilds/:id/section/:name', requireGuildAdmin, wrap(async (req, res) => {
    const name = req.params.name;
    if (!own(SANITIZE, name)) return bad(res, 'Unknown section');
    const clean = SANITIZE[name](req.body ?? {});
    const refErr = checkRefs(req.guild, clean); if (refErr) return bad(res, refErr);
    if (name === 'customcmds') {
      const clash = clean.commands.find(c => client.commands.has(c.name) || client.aliases?.has(c.name));
      if (clash) return bad(res, `"${clash.name}" is already a built-in command — pick another name`);
    }
    await save(req, { [name]: clean }, `Updated ${MODULES[name]?.name ?? name} settings`);
    res.json({ ok: true });
  }));

  // Per-command settings
  api.put('/guilds/:id/commands', requireGuildAdmin, wrap(async (req, res) => {
    const input = req.body?.commandSettings;
    if (!input || typeof input !== 'object') return bad(res, 'commandSettings required');
    const clean = {}, lists = ['deniedRoleIds', 'allowedRoleIds', 'allowedChannelIds', 'deniedChannelIds'];
    for (const [name, s] of Object.entries(input)) {
      if (!client.commands.has(name)) return bad(res, `Unknown command: ${name}`);
      const o = {};
      if (s.enabled === false) o.enabled = false;
      for (const l of lists) { const arr = [...new Set((Array.isArray(s[l]) ? s[l] : []).map(String).filter(x => SNOWFLAKE.test(x)))].slice(0, 25); if (arr.length) o[l] = arr; }
      if (Object.keys(o).length) clean[name] = o;
    }
    const refErr = checkRefs(req.guild, clean); if (refErr) return bad(res, refErr);
    await save(req, { commandSettings: clean }, `Updated command settings (${Object.keys(clean).length} customised)`);
    res.json({ ok: true });
  }));

  // Delegated moderation permissions
  api.put('/guilds/:id/permissions', requireGuildAdmin, wrap(async (req, res) => {
    const input = req.body?.commandPerms;
    if (!input || typeof input !== 'object') return bad(res, 'commandPerms required');
    const clean = {};
    for (const [action, roles] of Object.entries(input)) {
      if (!own(ACTIONS, action)) return bad(res, `Unknown action: ${action}`);
      if (!Array.isArray(roles) || roles.length > 25) return bad(res, `Bad roles for ${action}`);
      const ids = [...new Set(roles.map(String))];
      if (ids.some(id => !roleOk(req.guild, id))) return bad(res, `Unknown role for ${action}`);
      if (ids.length) clean[action] = ids;
    }
    await save(req, { commandPerms: clean }, `Updated moderation permissions (${Object.keys(clean).length} actions delegated)`);
    res.json({ ok: true });
  }));

  // General settings
  api.put('/guilds/:id/settings', requireGuildAdmin, wrap(async (req, res) => {
    const { prefix, modRoleId, muteRoleId, logChannelId, managerRoleIds, nickname } = req.body ?? {};
    const set = {};
    const optId = v => (v === null || v === '' || v === undefined) ? null : String(v);
    if (prefix !== undefined) {
      const p = String(prefix).trim();
      if (!p || p.length > 5 || /\s/.test(p)) return bad(res, 'Prefix must be 1-5 characters, no spaces');
      set.prefix = p;
    }
    for (const [k, v] of Object.entries({ modRoleId, muteRoleId })) if (v !== undefined) {
      const id = optId(v); if (id && !roleOk(req.guild, id)) return bad(res, `Unknown role for ${k}`); set[k] = id;
    }
    if (logChannelId !== undefined) { const id = optId(logChannelId); if (id && !chanOk(req.guild, id)) return bad(res, 'Unknown log channel'); set.logChannelId = id; }
    if (managerRoleIds !== undefined) {
      if (!req.access.canEditManagers) return res.status(403).json({ error: 'Only the server owner or an Administrator can change Manager roles' });
      const ids = [...new Set((Array.isArray(managerRoleIds) ? managerRoleIds : []).map(String))].slice(0, 10);
      if (ids.some(id => !req.guild.roles.cache.has(id))) return bad(res, 'Unknown manager role');
      set.managerRoleIds = ids;
    }
    if (nickname !== undefined) {
      const n = String(nickname).trim().slice(0, 32);
      try { await req.guild.members.me.setNickname(n || null, 'Dashboard'); } catch { return bad(res, 'I need the Change Nickname permission to do that'); }
    }
    await save(req, set, 'Updated general settings');
    try { require('../events/messageCreate').invalidatePrefix(req.guild.id); } catch { /* ignore */ }
    res.json({ ok: true });
  }));

  // Giveaway settings (manager role, log channel, blacklist, bonus-entry roles)
  api.put('/guilds/:id/giveaways', requireGuildAdmin, wrap(async (req, res) => {
    const b = req.body ?? {}, optId = v => (v === null || v === '' || v === undefined) ? null : String(v);
    const set = {};
    for (const f of ['gwyManagerRoleId', 'gwyBlacklistRoleId']) { const id = optId(b[f]); if (id && !roleOk(req.guild, id)) return bad(res, `Unknown role (${f})`); set[f] = id; }
    const log = optId(b.gwyLogChannelId); if (log && !chanOk(req.guild, log)) return bad(res, 'Unknown log channel'); set.gwyLogChannelId = log;
    set.gwyBonusEnabled = b.gwyBonusEnabled !== false;
    const seen = new Set(), roles = [];
    for (const r of (Array.isArray(b.gwyRoles) ? b.gwyRoles : []).slice(0, 25)) {
      const roleId = String(r?.roleId ?? ''); if (!roleId || seen.has(roleId)) continue;
      if (!req.guild.roles.cache.has(roleId)) return bad(res, 'Unknown bonus role');
      seen.add(roleId); roles.push({ roleId, entries: Math.min(100, Math.max(1, parseInt(r.entries, 10) || 2)), label: String(r.label ?? '').trim().slice(0, 30) });
    }
    set.gwyRoles = roles;
    await save(req, set, `Updated giveaway settings (${roles.length} bonus roles)`);
    res.json({ ok: true });
  }));

  // Minimum 3-word message counter channels
  api.put('/guilds/:id/msgcounter', requireGuildAdmin, wrap(async (req, res) => {
    const ids = [...new Set((Array.isArray(req.body?.msgChannelIds) ? req.body.msgChannelIds : []).map(String))].slice(0, 25);
    if (ids.some(id => !chanOk(req.guild, id))) return bad(res, 'Unknown channel');
    await save(req, { msgChannelIds: ids }, `Updated message-counter channels (${ids.length})`);
    res.json({ ok: true });
  }));

  // Tickets
  api.put('/guilds/:id/tickets', requireGuildAdmin, wrap(async (req, res) => {
    const b = req.body ?? {}, guild = req.guild;
    const types = Array.isArray(b.types) ? b.types : [];
    if (!types.length || types.length > MAX_TYPES) return bad(res, `Add between 1 and ${MAX_TYPES} ticket types`);
    const optId = v => (v === null || v === '' || v === undefined) ? null : String(v);
    const seen = new Set(), cleanTypes = [];
    for (const t of types) {
      const label = String(t.label ?? '').trim().slice(0, 80);
      if (!label) return bad(res, 'Every ticket type needs a label');
      let key = slugKey(t.key || label) || 'ticket';
      while (seen.has(key)) key = `${key.slice(0, 17)}-${seen.size}`;
      seen.add(key);
      const staff = optId(t.staffRoleId), cat = optId(t.categoryId);
      if (staff && !roleOk(guild, staff)) return bad(res, `Unknown staff role on "${label}"`);
      if (cat && !chanOk(guild, cat)) return bad(res, `Unknown category on "${label}"`);
      const emoji = String(t.emoji ?? '').trim().slice(0, 64) || null;
      if (emoji && !validEmoji(emoji)) return bad(res, `Invalid emoji on "${label}" — use a unicode emoji or <:name:id>`);
      cleanTypes.push({ key, label, emoji, style: ['Primary', 'Secondary', 'Success', 'Danger'].includes(t.style) ? t.style : 'Primary',
        description: String(t.description ?? '').trim().slice(0, 100), welcomeMessage: String(t.welcomeMessage ?? '').trim().slice(0, 512), staffRoleId: staff, categoryId: cat });
    }
    const set = { types: cleanTypes };
    if (b.panelTitle !== undefined) set.panelTitle = String(b.panelTitle).trim().slice(0, 100) || 'Support Center';
    if (b.panelDesc !== undefined)  set.panelDesc  = String(b.panelDesc).trim().slice(0, 1000);
    if (b.panelGifUrl !== undefined) {
      const u = String(b.panelGifUrl).trim();
      if (u) { try { if (!/^https?:$/.test(new URL(u).protocol)) throw 0; } catch { return bad(res, 'Image URL must start with https://'); } }
      set.panelGifUrl = u || null;
    }
    if (b.mode !== undefined)       set.mode = b.mode === 'select' ? 'select' : 'buttons';
    if (b.panelColor !== undefined) { const c = String(b.panelColor ?? '').trim(); if (c && !/^#?[0-9a-f]{6}$/i.test(c)) return bad(res, 'Panel colour must be a hex colour like #5865f2'); set.panelColor = c ? '#' + c.replace('#', '').toLowerCase() : null; }
    if (b.maxPerUser !== undefined) set.maxPerUser = Math.min(10, Math.max(1, parseInt(b.maxPerUser, 10) || 1));
    for (const f of ['staffRoleId', 'adminRoleId']) if (b[f] !== undefined) { const id = optId(b[f]); if (id && !roleOk(guild, id)) return bad(res, `Unknown ${f}`); set[f] = id; }
    if (b.categoryId !== undefined)   { const id = optId(b.categoryId);   if (id && !chanOk(guild, id)) return bad(res, 'Unknown category'); set.categoryId = id; }
    if (b.logChannelId !== undefined) { const id = optId(b.logChannelId); if (id && !chanOk(guild, id)) return bad(res, 'Unknown log channel'); set.logChannelId = id; }
    if (b.panelChannelId !== undefined) { const id = optId(b.panelChannelId); if (id && !chanOk(guild, id)) return bad(res, 'Unknown panel channel'); set.panelChannelId = id; }
    guildSync.mark(guild.id, { by: actor(req), tab: req.tab });
    await TicketPanel.updateOne({ guildId: guild.id }, { $set: set }, { upsert: true });
    await logActivity(req, `Updated tickets (${cleanTypes.length} types)`);
    res.json({ ok: true });
  }));

  api.post('/guilds/:id/tickets/post', requireGuildAdmin, wrap(async (req, res) => {
    const panel = await TicketPanel.findOne({ guildId: req.guild.id });
    if (!panel) return bad(res, 'Save your ticket settings first');
    const channelId = (req.body?.channelId && String(req.body.channelId)) || panel.panelChannelId;
    const channel = channelId && req.guild.channels.cache.get(channelId);
    if (!channel?.isTextBased()) return bad(res, 'Pick a text channel for the panel');
    if (!channel.permissionsFor(req.guild.members.me).has(['ViewChannel', 'SendMessages', 'EmbedLinks'])) return bad(res, 'I need View, Send Messages and Embed Links in that channel');
    await postPanel(req.guild, panel.toObject(), channel);
    await logActivity(req, 'Posted the ticket panel');
    res.json({ ok: true });
  }));

  // ── Live updates (Server-Sent Events) ─────────────────────────────────────
  api.get('/guilds/:id/events', requireGuildAdmin, (req, res) => {
    const sess = req.session; sess.streams ??= new Set();
    if (sess.streams.size >= 5) return res.status(429).json({ error: 'Too many open tabs' });
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders?.(); res.write('retry: 3000\n: connected\n\n');
    sess.streams.add(res);
    const tab = String(req.query.t || '').slice(0, 32);
    const off = bus.onGuild(req.guild.id, evt => { if (evt.tab && evt.tab === tab) return; res.write(`event: ${evt.type}\ndata: ${JSON.stringify({ by: evt.by ?? null })}\n\n`); });
    const beat = setInterval(() => {
      if (!sessions.has(cookies(req)[COOKIE])) { closeStreams(sess, 'revoked'); return; }
      res.write(': ping\n\n');
    }, 20_000);
    req.on('close', () => { clearInterval(beat); off(); sess.streams?.delete(res); });
  });

  // Discord-side structure changes (roles / channels) → refresh pickers in open dashboards
  const pokeTimers = new Map();
  const poke = guild => {
    if (!guild?.id) return; clearTimeout(pokeTimers.get(guild.id));
    pokeTimers.set(guild.id, setTimeout(() => { pokeTimers.delete(guild.id); bus.emitGuild(guild.id, { type: 'discord', by: 'Discord', tab: null }); }, 1000));
  };
  for (const ev of ['roleCreate', 'roleDelete', 'roleUpdate', 'channelCreate', 'channelDelete', 'channelUpdate'])
    client.on(ev, (a, b) => poke((b ?? a).guild));

  // Privacy Policy / Terms of Service (required for a public bot) — templates in dashboard/legal/
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const legal = name => (req, res) => {
    let html; try { html = fs.readFileSync(path.join(__dirname, 'legal', `${name}.html`), 'utf8'); } catch { return res.status(404).send('Not found'); }
    const contact = process.env.CONTACT_EMAIL ? `<a href="mailto:${esc(process.env.CONTACT_EMAIL)}">${esc(process.env.CONTACT_EMAIL)}</a>` : (links.supportUrl() ? `<a href="${esc(links.supportUrl())}">our support server</a>` : 'the bot owner on Discord');
    res.type('html').send(html.replace(/\{\{BOT\}\}/g, esc(require('../config/config').BOT_NAME)).replace(/\{\{CONTACT\}\}/g, contact).replace(/\{\{UPDATED\}\}/g, esc(process.env.LEGAL_UPDATED || new Date().toISOString().slice(0, 10))));
  };
  app.get('/privacy', legal('privacy')); app.get('/terms', legal('terms'));

  app.use('/api', api);
  app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m' }));
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

  const server = app.listen(PORT, () => logger.info(`[Dashboard] Listening on :${PORT} — ${baseUrl}${keyLoginAllowed ? '' : '  (access-key login disabled: needs HTTPS)'}`));
  return { app, server };
}

module.exports = { startDashboard };
