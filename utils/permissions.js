// ─────────────────────────────────────────────
//   utils/permissions.js — Permission Helpers
// ─────────────────────────────────────────────
'use strict';

const { PermissionsBitField } = require('discord.js');
const BotConfig = require('../models/BotConfig');
const GuildModel = require('../models/Guild');

/**
 * Check if a member has a required Discord permission.
 */
function hasDiscordPerm(member, permission) {
  return member.permissions.has(permission);
}

/**
 * Always passes for Administrators.
 * Then checks the server's configured mod role.
 */
async function isModOrAdmin(member, guildId) {
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  const guildData = await GuildModel.findOne({ guildId }, 'modRoleId').lean();
  if (!guildData?.modRoleId) return false;
  return member.roles.cache.has(guildData.modRoleId);
}

/**
 * Passes for: Administrator, Mod Role, OR XP Manager Role.
 * Used by XP admin commands (addxp, removexp, resetxp, resetusermsg).
 */
async function isXpManagerOrAdmin(member, guildId) {
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  const guildData = await GuildModel.findOne(
    { guildId },
    'modRoleId xpManagerRoleId',
  ).lean();
  if (guildData?.modRoleId       && member.roles.cache.has(guildData.modRoleId))       return true;
  if (guildData?.xpManagerRoleId && member.roles.cache.has(guildData.xpManagerRoleId)) return true;
  return false;
}

/**
 * Passes for: Administrator, Mod Role, OR Giveaway Manager Role.
 * Used by all giveaway conduct commands (gstart, gend, greroll).
 */
async function isGwyManagerOrAdmin(member, guildId) {
  if (await isBotAdmin(member.id)) return true;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  const g = await GuildModel.findOne({ guildId }, 'modRoleId gwyManagerRoleId botAdminRoleId managerRoleIds').lean();
  const has = id => id && member.roles.cache.has(id);
  if (has(g?.botAdminRoleId) || has(g?.gwyManagerRoleId) || has(g?.modRoleId)) return true;
  return !!g?.managerRoleIds?.some(id => member.roles.cache.has(id));      // dashboard Manager roles
}

/**
 * Check bot has required permissions in a channel.
 */
function botHasPerm(guild, channel, ...permissions) {
  const botMember = guild.members.me;
  if (!botMember) return false;
  return channel.permissionsFor(botMember).has(permissions);
}



// ─────────────────────────────────────────────────────────────────────────────
//   Delegated per-action permissions + role hierarchy
// ─────────────────────────────────────────────────────────────────────────────
const permCache = new Map();           // guildId -> { value, expiry }
const PERM_TTL  = 60_000;

async function getPermConfig(guildId) {
  const hit = permCache.get(guildId);
  if (hit && Date.now() < hit.expiry) return hit.value;
  const g = await GuildModel.findOne({ guildId }, 'modRoleId commandPerms managerRoleIds').lean();
  const value = { modRoleId: g?.modRoleId ?? null, commandPerms: g?.commandPerms ?? {}, managerRoleIds: g?.managerRoleIds ?? [] };
  permCache.set(guildId, { value, expiry: Date.now() + PERM_TTL });
  return value;
}

function invalidatePermCache(guildId) { permCache.delete(guildId); }

/**
 * Can this member run `action`?
 *  - server owner / Administrator: always
 *  - roles configured for the action: member must hold one of them
 *    (no Discord permission needed — that is the point of delegation)
 *  - nothing configured: falls back to the legacy mod role
 */
async function can(member, action) {
  if (!member?.guild) return false;
  if (member.id === member.guild.ownerId) return true;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  const cfg   = await getPermConfig(member.guild.id);
  if (cfg.managerRoleIds?.some(id => member.roles.cache.has(id))) return true;   // dashboard managers
  const roles = cfg.commandPerms?.[action];
  if (Array.isArray(roles) && roles.length) return roles.some(id => member.roles.cache.has(id));
  return !!(cfg.modRoleId && member.roles.cache.has(cfg.modRoleId));
}

/**
 * Role-hierarchy check for moderation on a member.
 * Returns { ok: true } or { ok: false, reason }.
 */
function checkHierarchy(executor, target) {
  const guild = executor.guild;
  const me    = guild.members.me;
  if (!target) return { ok: true };
  if (target.id === executor.id)   return { ok: false, reason: 'You cannot use this on yourself.' };
  if (target.id === guild.ownerId) return { ok: false, reason: 'You cannot moderate the server owner.' };
  if (me && target.id === me.id)   return { ok: false, reason: 'Nice try — I will not moderate myself.' };

  if (executor.id !== guild.ownerId &&
      executor.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    return { ok: false, reason: 'That member\'s highest role is equal to or higher than yours.' };
  }
  if (me && me.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    return { ok: false, reason: 'That member\'s highest role is equal to or higher than **mine**. Move my role higher.' };
  }
  return { ok: true };
}

/** Bot owners: OWNER_IDS / application owner (see utils/owners.js), plus legacy BOT_OWNER_ID. */
async function isBotOwner(userId) {
  return require('./owners').isOwner(userId) || (!!process.env.BOT_OWNER_ID && userId === process.env.BOT_OWNER_ID);
}
/** Bot admins: owners + anyone added with /setbotadmin. */
async function isBotAdmin(userId) {
  if (await isBotOwner(userId)) return true;
  const bc = await BotConfig.findOne({ key: 'global' }, 'botAdmins').lean();
  return (bc?.botAdmins ?? []).includes(userId);
}

/** Administrator permission, a bot admin/owner, or a dashboard Manager role. */
async function isAdminOrHigher(member, guildId) {
  if (await isBotAdmin(member.id)) return true;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  const g = await GuildModel.findOne({ guildId }, 'managerRoleIds').lean();
  return !!g?.managerRoleIds?.some(id => member.roles.cache.has(id));
}

module.exports = {
  isBotOwner, isBotAdmin, isAdminOrHigher,
  hasDiscordPerm, isModOrAdmin, isXpManagerOrAdmin, isGwyManagerOrAdmin, botHasPerm,
  can, checkHierarchy, getPermConfig, invalidatePermCache,
};
