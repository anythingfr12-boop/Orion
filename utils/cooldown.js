// ─────────────────────────────────────────────
//   utils/cooldown.js — In-Memory Cooldown Manager
// ─────────────────────────────────────────────
'use strict';

// Map<commandName, Map<userId, expiresAt>>
const cooldowns = new Map();

module.exports = {
  /**
   * Check if user is on cooldown.
   * Returns remaining ms (> 0) if on cooldown, else 0.
   */
  check(commandName, userId) {
    if (!cooldowns.has(commandName)) return 0;
    const userMap = cooldowns.get(commandName);
    const expiry = userMap.get(userId);
    if (!expiry) return 0;
    const remaining = expiry - Date.now();
    if (remaining <= 0) {
      userMap.delete(userId);
      return 0;
    }
    return remaining;
  },

  /**
   * Set cooldown for a user on a command.
   * @param {string} commandName
   * @param {string} userId
   * @param {number} durationMs
   */
  set(commandName, userId, durationMs) {
    if (!cooldowns.has(commandName)) {
      cooldowns.set(commandName, new Map());
    }
    cooldowns.get(commandName).set(userId, Date.now() + durationMs);
  },

  /**
   * Forcefully clear a user's cooldown (e.g. on error).
   */
  clear(commandName, userId) {
    cooldowns.get(commandName)?.delete(userId);
  },

  /**
   * Sweep expired entries to prevent memory leak.
   * Call this periodically (e.g. every 10 min).
   */
  sweep() {
    const now = Date.now();
    for (const [cmd, userMap] of cooldowns) {
      for (const [uid, expiry] of userMap) {
        if (expiry <= now) userMap.delete(uid);
      }
      if (userMap.size === 0) cooldowns.delete(cmd);
    }
  },
};
