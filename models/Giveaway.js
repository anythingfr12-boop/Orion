// models/Giveaway.js  —  Mongoose (MongoDB edition)
'use strict';
const mongoose = require('mongoose');

const BonusRoleSchema = new mongoose.Schema({
  roleId:  { type: String, required: true },
  entries: { type: Number, default: 2 },
  label:   { type: String, default: '' },
}, { _id: false });

const GiveawaySchema = new mongoose.Schema({
  guildId:          { type: String, required: true, index: true },
  channelId:        { type: String, required: true },
  messageId:        { type: String, default: null },
  hostedBy:         { type: String, required: true },
  prize:            { type: String, required: true },
  winners:          { type: Number, default: 1 },
  endsAt:           { type: Number, required: true },
  description:      { type: String, default: null },
  bannerUrl:        { type: String, default: null },
  entries:          { type: [String], default: [] },
  winnerIds:        { type: [String], default: [] },
  ended:            { type: Boolean, default: false, index: true },
  paused:           { type: Boolean, default: false },
  autoReroll:       { type: Boolean, default: false },
  bonusRoles:       { type: [BonusRoleSchema], default: [] },
  requiredRoleId:   { type: String, default: null },
  blacklistRoleId:  { type: String, default: null },
  // ── Enhanced fields ────────────────────────────────────────────────────────
  donor:            { type: String, default: null },
  minAccountAge:    { type: Number, default: 0 },
  minServerAge:     { type: Number, default: 0 },
  pingRoleId:       { type: String, default: null },
  dropGiveaway:     { type: Boolean, default: false },
  minMessages:      { type: Number, default: 0 },
  minMsgChannelId:  { type: String, default: null },
  mentionRequired:  { type: String, default: null },
  // ── Drop-specific fields ─────────────────────────────────────────────────
  // Fresh, per-drop message counter — separate from the lifetime UserActivity
  // counts used by regular (gstart) giveaways. Counts only messages sent in
  // THIS drop's channel after THIS drop started, so requirement completion
  // can never be satisfied by old/pre-existing chat history.
  dropMsgCounts:    { type: Map, of: Number, default: {} },
}, { timestamps: true });

GiveawaySchema.index({ guildId: 1, ended: 1 });

// ── Static: server-wide giveaway stats ────────────────────────────────────────
GiveawaySchema.statics.getStats = async function(guildId) {
  const result = await this.aggregate([
    { $match: { guildId } },
    { $group: {
      _id:          null,
      total:        { $sum: 1 },
      active:       { $sum: { $cond: [{ $eq: ['$ended', false] }, 1, 0] } },
      ended:        { $sum: { $cond: [{ $eq: ['$ended', true]  }, 1, 0] } },
      totalEntries: { $sum: { $size: '$entries'   } },
      totalWinners: { $sum: { $size: '$winnerIds' } },
      maxEntries:   { $max: { $size: '$entries'   } },
    }},
  ]);
  const s = result[0] ?? {};
  return {
    total:        s.total        ?? 0,
    active:       s.active       ?? 0,
    ended:        s.ended        ?? 0,
    totalEntries: s.totalEntries ?? 0,
    totalWinners: s.totalWinners ?? 0,
    maxEntries:   s.maxEntries   ?? 0,
  };
};

module.exports = mongoose.models.Giveaway ?? mongoose.model('Giveaway', GiveawaySchema);
