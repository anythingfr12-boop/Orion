// schedulers/reset.js  —  Automatic Daily & Weekly XP Resets
'use strict';

const User   = require('../models/User');
const logger = require('../utils/logger');
const cfg    = require('../config/config');

/**
 * Returns ms until the next UTC hour:minute occurrence.
 */
function msUntil(targetHour, targetMin = 0) {
  const now  = new Date();
  const next = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    targetHour,
    targetMin,
    0, 0,
  ));
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return next - now;
}

/**
 * Returns ms until the next weekly reset (Monday 00:00 UTC by default).
 */
function msUntilWeekly() {
  const now      = new Date();
  const day      = now.getUTCDay();            // 0=Sun … 6=Sat
  const target   = cfg.WEEKLY_RESET_DAY ?? 1; // Monday
  let daysAhead  = (target - day + 7) % 7;
  if (daysAhead === 0) daysAhead = 7;          // schedule for next week if already on target day

  const next = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + daysAhead,
    cfg.WEEKLY_RESET_HOUR ?? 0,
    0, 0, 0,
  ));
  return next - now;
}

async function runDailyReset() {
  try {
    const res = await User.updateMany({}, { $set: { dailyXp: 0 } });
    logger.info(`[Scheduler] Daily XP reset — ${res.modifiedCount} users`);
  } catch (err) {
    logger.error('[Scheduler] Daily reset failed', err);
  }
}

async function runWeeklyReset() {
  try {
    const res = await User.updateMany({}, { $set: { weeklyXp: 0 } });
    logger.info(`[Scheduler] Weekly XP reset — ${res.modifiedCount} users`);
  } catch (err) {
    logger.error('[Scheduler] Weekly reset failed', err);
  }
}

/**
 * Bootstrap both schedulers. Call once from ready.js.
 */
function startSchedulers() {
  // ── Daily reset ─────────────────────────────────────────────────
  const dailyMs = msUntil(cfg.DAILY_RESET_HOUR ?? 0);
  logger.info(`[Scheduler] Daily XP reset in ${Math.round(dailyMs / 60000)} min`);

  setTimeout(function tickDaily() {
    runDailyReset();
    setTimeout(tickDaily, 86_400_000); // every 24h
  }, dailyMs);

  // ── Weekly reset ────────────────────────────────────────────────
  const weeklyMs = msUntilWeekly();
  logger.info(`[Scheduler] Weekly XP reset in ${Math.round(weeklyMs / 3_600_000)} h`);

  setTimeout(function tickWeekly() {
    runWeeklyReset();
    setTimeout(tickWeekly, 7 * 86_400_000); // every 7 days
  }, weeklyMs);
}

module.exports = { startSchedulers, runDailyReset, runWeeklyReset };
