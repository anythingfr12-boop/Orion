// models/MsgDaily.js  —  Per-user counted messages for ONE IST calendar day
'use strict';
const mongoose = require('mongoose');

const MsgDailySchema = new mongoose.Schema({
  guildId:  { type: String, required: true },
  userId:   { type: String, required: true },
  day:      { type: String, required: true },   // 'YYYY-MM-DD' in IST (resets at 12:00 AM IST)
  count:    { type: Number, default: 0, min: 0 },
  expireAt: { type: Date },                     // old days are auto-deleted by MongoDB (TTL)
}, { timestamps: true });
MsgDailySchema.index({ guildId: 1, userId: 1, day: 1 }, { unique: true });
MsgDailySchema.index({ guildId: 1, day: 1, count: -1 });
MsgDailySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.MsgDaily ?? mongoose.model('MsgDaily', MsgDailySchema);
