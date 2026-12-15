// models/User.js  —  XP, Level & Message Tracking
'use strict';

const { Schema, model } = require('mongoose');

const userSchema = new Schema({
  userId:  { type: String, required: true },
  guildId: { type: String, required: true },

  // All-time XP & level
  xp:    { type: Number, default: 0 },
  level: { type: Number, default: 0 },

  // Weekly tracking (reset every Monday)
  weeklyXp: { type: Number, default: 0 },

  // Daily tracking (reset every midnight UTC)
  dailyXp: { type: Number, default: 0 },

  // Message counts (total messages that earned XP / passed the XP filter)
  messageCount:        { type: Number, default: 0 },
  weeklyMessageCount:  { type: Number, default: 0 },
  dailyMessageCount:   { type: Number, default: 0 },

  // Last XP grant timestamp (anti-spam)
  lastXpAt: { type: Number, default: 0 },
}, { timestamps: true });

// Compound indexes for fast leaderboard queries
userSchema.index({ guildId: 1, xp:        -1 });
userSchema.index({ guildId: 1, weeklyXp:  -1 });
userSchema.index({ guildId: 1, dailyXp:   -1 });
userSchema.index({ userId: 1, guildId: 1 }, { unique: true });

module.exports = model('User', userSchema);
