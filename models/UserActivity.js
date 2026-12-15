// models/UserActivity.js  —  Mongoose (MongoDB edition)
'use strict';
const mongoose = require('mongoose');

// ── In-memory anti-spam: track consecutive same-user messages per channel ─────
// channelId -> { userId, streak }
const _channelLast = new Map();

/**
 * Returns true if this message should be counted (anti-spam pass).
 * Up to 2 consecutive messages from the same user count;
 * the 3rd+ consecutive message in the same channel does NOT count.
 */
function shouldCount(channelId, userId) {
  const last = _channelLast.get(channelId) ?? { userId: null, streak: 0 };
  if (last.userId === userId) {
    const streak = last.streak + 1;
    _channelLast.set(channelId, { userId, streak });
    return streak <= 2;
  }
  _channelLast.set(channelId, { userId, streak: 1 });
  return true;
}

// ── Schemas ───────────────────────────────────────────────────────────────────
const ActivitySchema = new mongoose.Schema({
  guildId:   { type: String, required: true },
  userId:    { type: String, required: true },
  channelId: { type: String, required: true, default: '*' }, // '*' = server-wide
  msgCount:  { type: Number, default: 0 },
}, { timestamps: true });
ActivitySchema.index({ guildId: 1, userId: 1, channelId: 1 }, { unique: true });

const MentionSchema = new mongoose.Schema({
  guildId:     { type: String, required: true },
  userId:      { type: String, required: true },
  mentionedId: { type: String, required: true },
  count:       { type: Number, default: 0 },
});
MentionSchema.index({ guildId: 1, userId: 1, mentionedId: 1 }, { unique: true });

const ActivityModel = mongoose.models.UserActivity ?? mongoose.model('UserActivity', ActivitySchema);
const MentionModel  = mongoose.models.UserMention  ?? mongoose.model('UserMention',  MentionSchema);

// ── API (same interface as PostgreSQL version) ────────────────────────────────
const UserActivity = {
  shouldCount,

  async track(guildId, userId, channelId) {
    // Increment server-wide ('*') and channel-specific counts atomically
    await Promise.all([
      ActivityModel.findOneAndUpdate(
        { guildId, userId, channelId: '*' },
        { $inc: { msgCount: 1 } },
        { upsert: true, new: true }
      ),
      ActivityModel.findOneAndUpdate(
        { guildId, userId, channelId },
        { $inc: { msgCount: 1 } },
        { upsert: true, new: true }
      ),
    ]);
  },

  async getCount(guildId, userId, channelId = '*') {
    const doc = await ActivityModel.findOne({ guildId, userId, channelId }).lean();
    return doc?.msgCount ?? 0;
  },

  async recordMentions(guildId, userId, mentionedIds) {
    if (!mentionedIds?.length) return;
    await Promise.all(mentionedIds.map(mentionedId =>
      MentionModel.findOneAndUpdate(
        { guildId, userId, mentionedId },
        { $inc: { count: 1 } },
        { upsert: true }
      )
    ));
  },

  async hasMentioned(guildId, userId, mentionedId) {
    const doc = await MentionModel.findOne({ guildId, userId, mentionedId }).lean();
    return (doc?.count ?? 0) > 0;
  },

  async getSummary(guildId, userId) {
    return ActivityModel.find({ guildId, userId }).sort({ msgCount: -1 }).lean();
  },
};

module.exports = UserActivity;
