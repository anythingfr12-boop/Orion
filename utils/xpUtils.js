// ─────────────────────────────────────────────
//   utils/xpUtils.js — XP & Level Calculations
// ─────────────────────────────────────────────
'use strict';

const cfg = require('../config/config');

/**
 * XP needed to reach a given level.
 * Formula: 5 * (level^2) + 50 * level + 100
 */
function xpForLevel(level) {
  return 5 * (level ** 2) + 50 * level + 100;
}

/**
 * Determine level from total XP.
 */
function levelFromXp(totalXp) {
  let level = 0;
  let accumulated = 0;
  while (true) {
    const needed = xpForLevel(level);
    if (accumulated + needed > totalXp) break;
    accumulated += needed;
    level++;
  }
  return { level, levelXp: totalXp - accumulated, nextXp: xpForLevel(level) };
}

/**
 * Generate random XP for a message (within configured range).
 */
function randomXp() {
  const { MIN_PER_MSG, MAX_PER_MSG } = cfg.XP;
  return Math.floor(Math.random() * (MAX_PER_MSG - MIN_PER_MSG + 1)) + MIN_PER_MSG;
}

module.exports = { xpForLevel, levelFromXp, randomXp };
