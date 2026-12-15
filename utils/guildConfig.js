// ─────────────────────────────────────────────────────────────────────────────
//   utils/guildConfig.js — cached, fully-defaulted per-guild module config
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const GuildModel = require('../models/Guild');
const { MODULES, mergeDefaults } = require('../config/modules');

const cache = new Map();
const TTL = 30_000;

async function getConfig(guildId) {
  const hit = cache.get(guildId);
  if (hit && Date.now() < hit.expiry) return hit.value;
  const g = await GuildModel.findOne({ guildId }).lean();
  const modules = {};
  for (const [k, m] of Object.entries(MODULES)) modules[k] = g?.modules?.[k] ?? m.defaultOn;
  const value = {
    modules,
    managerRoleIds: g?.managerRoleIds ?? [],
    moderation: mergeDefaults('moderation', g?.moderation),
    automod:    mergeDefaults('automod',    g?.automod),
    autoroles:  mergeDefaults('autoroles',  g?.autoroles),
    antiraid:   mergeDefaults('antiraid',   g?.antiraid),
    customcmds: mergeDefaults('customcmds', g?.customcmds),
    autoresponder: mergeDefaults('autoresponder', g?.autoresponder),
    welcome:    mergeDefaults('welcome',    g?.welcome),
    logging:    mergeDefaults('logging',    g?.logging),
    commandSettings: g?.commandSettings ?? {},
    legacyLogChannelId: g?.logChannelId ?? null,
    muteRoleId: g?.muteRoleId ?? null,
  };
  cache.set(guildId, { value, expiry: Date.now() + TTL });
  return value;
}
const invalidateConfig = guildId => cache.delete(guildId);
const moduleEnabled = async (guildId, key) => (await getConfig(guildId)).modules[key] !== false;

module.exports = { getConfig, invalidateConfig, moduleEnabled };
