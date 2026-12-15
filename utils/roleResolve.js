// utils/roleResolve.js — turn "@mention", "<@&id>" or a raw role ID into a Role
'use strict';

async function resolveRole(guild, raw, mentions = null) {
  const fromMention = mentions?.roles?.first?.();
  if (fromMention) return fromMention;
  const id = String(raw ?? '').replace(/[<@&>\s]/g, '');
  if (!/^\d{15,22}$/.test(id)) return null;
  return guild.roles.cache.get(id) ?? await guild.roles.fetch(id).catch(() => null);
}

module.exports = { resolveRole };
