// utils/msgCounter.js  —  "minimum 3-word message" counter
//
// A message counts only when ALL of these are true:
//   1. it was sent in a channel set with /msgchannel
//   2. it is not a bot command
//   3. it has at least REQUIRED_WORDS words (mentions, emoji, links and
//      punctuation-only tokens are NOT words)
//   4. it is not one of the same user's 4th+ messages in a row in that channel
//      (MAX_STREAK in a row count; any message from someone else resets it)
//   5. it is not too similar to something that same user just sent (spam)
'use strict';
const Guild    = require('../models/Guild');
const MsgCount = require('../models/MsgCount');
const MsgDaily = require('../models/MsgDaily');

// ── Tunables ─────────────────────────────────────────────────────────────────
const REQUIRED_WORDS = 3;          // message must have at least this many words
const MAX_STREAK     = 3;          // 3 in a row count — the 4th+ in a row does not
const SPAM_WINDOW_MS = 2 * 60_000; // compare against what the user sent in the last 2 min…
const SPAM_HISTORY   = 6;          // …and at most their last 6 eligible messages
const SIMILARITY     = 0.85;       // 0–1. Lower = stricter (more spam caught), higher = more lenient

// ── Channel-list cache (so we don't hit the DB on every message) ─────────────
const CHANNEL_TTL = 300_000;
const chanCache   = new Map();     // guildId -> { set: Set<channelId>, expiry }

function cachedChannels(guildId) {
  const c = chanCache.get(guildId);
  return c && Date.now() < c.expiry ? c.set : null;
}
async function loadChannels(guildId) {
  const g   = await Guild.findOne({ guildId }, 'msgChannelIds').lean();
  const set = new Set(g?.msgChannelIds ?? []);
  chanCache.set(guildId, { set, expiry: Date.now() + CHANNEL_TTL });
  return set;
}
function invalidateChannels(guildId) { chanCache.delete(guildId); }

// ── IST day helpers — the daily board resets at 12:00 AM IST (UTC+5:30, no DST) ─
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS        = 86_400_000;
const DAILY_KEEP_MS = 30 * DAY_MS;      // old daily rows are deleted ~30 days after their day ends

/** 'YYYY-MM-DD' for the IST calendar day that `ts` falls in. */
function istDay(ts = Date.now()) { return new Date(ts + IST_OFFSET_MS).toISOString().slice(0, 10); }
/** Epoch ms of the next 12:00 AM IST. */
function nextResetMs(ts = Date.now()) { return (Math.floor((ts + IST_OFFSET_MS) / DAY_MS) + 1) * DAY_MS - IST_OFFSET_MS; }
function dailyInsertFields(ts = Date.now()) { return { expireAt: new Date(nextResetMs(ts) + DAILY_KEEP_MS) }; }

// ── Text helpers ─────────────────────────────────────────────────────────────
function toWords(text) {
  return String(text ?? '')
    .replace(/<a?:\w+:\d+>/g, ' ')          // custom emoji
    .replace(/<(?:@[!&]?|#)\d+>/g, ' ')     // user / role / channel mentions
    .replace(/https?:\/\/\S+/gi, ' ')       // links
    .toLowerCase()
    .split(/\s+/)
    .map(w => w.replace(/[^\p{L}\p{N}]/gu, ''))   // strip punctuation + unicode emoji
    .filter(Boolean);
}

function bigrams(s) {
  const m = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const b = s.slice(i, i + 2);
    m.set(b, (m.get(b) ?? 0) + 1);
  }
  return m;
}
function dice(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a), B = bigrams(b);
  let inter = 0;
  for (const [k, v] of A) inter += Math.min(v, B.get(k) ?? 0);
  return (2 * inter) / ((a.length - 1) + (b.length - 1));
}

/** Build the comparison fingerprint of a word list. "hellooo" == "hello", word order ignored. */
function fingerprint(words) {
  const squashed = words.map(w => w.replace(/(.)\1+/g, '$1'));
  return { norm: squashed.join(' '), sorted: [...squashed].sort().join(' ') };
}
function isSimilar(a, b) {
  return a.norm === b.norm || a.sorted === b.sorted || dice(a.norm, b.norm) >= SIMILARITY;
}

// ── In-memory state ──────────────────────────────────────────────────────────
const streaks = new Map();   // channelId -> { userId, streak }
const history = new Map();   // `${guildId}:${userId}` -> [{ norm, sorted, ts }]

// Drop idle history so the Map can't grow forever
setInterval(() => {
  const cutoff = Date.now() - SPAM_WINDOW_MS;
  for (const [k, list] of history) {
    const fresh = list.filter(e => e.ts >= cutoff);
    if (fresh.length) history.set(k, fresh); else history.delete(k);
  }
}, 300_000).unref();

// ── Main entry — called from events/messageCreate.js for every guild message ─
async function handleMessage(message, isCommand) {
  const { guildId, channelId } = message;
  const channels = cachedChannels(guildId) ?? await loadChannels(guildId);
  if (!channels.has(channelId)) return;

  const userId = message.author.id;

  // Rule 4 — streak. EVERY message in the channel moves it, counted or not.
  const last   = streaks.get(channelId);
  const streak = last && last.userId === userId ? last.streak + 1 : 1;
  streaks.set(channelId, { userId, streak });
  if (streak > MAX_STREAK) return;

  // Rules 2 + 3
  if (isCommand) return;
  const words = toWords(message.content);
  if (words.length < REQUIRED_WORDS) return;

  // Rule 5 — spam / similar message check (always record it, so repeating keeps being flagged)
  const now  = Date.now();
  const key  = `${guildId}:${userId}`;
  const fp   = fingerprint(words);
  const prev = (history.get(key) ?? []).filter(e => now - e.ts <= SPAM_WINDOW_MS);
  const spam = prev.some(e => isSimilar(e, fp));
  prev.push({ ...fp, ts: now });
  history.set(key, prev.slice(-SPAM_HISTORY));
  if (spam) return;

  await Promise.all([
    MsgCount.updateOne({ guildId, userId }, { $inc: { count: 1 } }, { upsert: true }),
    MsgDaily.updateOne(
      { guildId, userId, day: istDay(now) },
      { $inc: { count: 1 }, $setOnInsert: dailyInsertFields(now) },
      { upsert: true }
    ),
  ]);
}

// ── Count helpers used by the commands ───────────────────────────────────────
async function getCount(guildId, userId) {
  const d = await MsgCount.findOne({ guildId, userId }, 'count').lean();
  return d?.count ?? 0;
}
async function getDailyCount(guildId, userId) {
  const d = await MsgDaily.findOne({ guildId, userId, day: istDay() }, 'count').lean();
  return d?.count ?? 0;
}
async function getRank(guildId, count) {
  if (count <= 0) return null;
  return (await MsgCount.countDocuments({ guildId, count: { $gt: count } })) + 1;
}

/**
 * Add (delta > 0) or remove (delta < 0) from a doc's `count`, never below 0.
 * Plain operators only (no update pipelines). Returns the new count.
 */
async function applyDelta(Model, filter, delta, onInsert = {}) {
  const ins = Object.keys(onInsert).length ? { $setOnInsert: onInsert } : {};
  if (delta >= 0) {
    const doc = await Model.findOneAndUpdate(filter, { $inc: { count: delta }, ...ins }, { upsert: true, new: true }).lean();
    return doc.count;
  }
  const n   = -delta;
  const hit = await Model.findOneAndUpdate({ ...filter, count: { $gte: n } }, { $inc: { count: -n } }, { new: true }).lean();
  if (hit) return hit.count;
  const doc = await Model.findOneAndUpdate(filter, { $set: { count: 0 }, ...ins }, { upsert: true, new: true }).lean();
  return doc.count;
}

/** Staff adjustment — applies to the total AND to today's (IST) count. Returns the new total. */
async function adjust(guildId, userId, delta) {
  const total = await applyDelta(MsgCount, { guildId, userId }, delta);
  await applyDelta(MsgDaily, { guildId, userId, day: istDay() }, delta, dailyInsertFields());
  return total;
}

/** One page of the leaderboard. type = 'daily' (today, IST) | 'total'. */
async function getBoard(guildId, type, page, pageSize) {
  const Model  = type === 'daily' ? MsgDaily : MsgCount;
  const filter = type === 'daily' ? { guildId, day: istDay(), count: { $gt: 0 } } : { guildId, count: { $gt: 0 } };
  const [total, rows] = await Promise.all([
    Model.countDocuments(filter),
    Model.find(filter, 'userId count').sort({ count: -1, updatedAt: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
  ]);
  return { total, rows };
}

module.exports = {
  handleMessage, invalidateChannels, getCount, getDailyCount, getRank, adjust, getBoard, istDay, nextResetMs,
  _internals: { toWords, fingerprint, isSimilar, dice, streaks, history, applyDelta }, // for tests
  CONFIG: { REQUIRED_WORDS, MAX_STREAK, SPAM_WINDOW_MS, SPAM_HISTORY, SIMILARITY },
};
