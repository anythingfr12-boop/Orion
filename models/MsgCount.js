// models/MsgCount.js  —  Per-user "minimum 3-word message" counter (separate from UserActivity)
'use strict';
const mongoose = require('mongoose');

const MsgCountSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId:  { type: String, required: true },
  count:   { type: Number, default: 0, min: 0 },
}, { timestamps: true });
MsgCountSchema.index({ guildId: 1, userId: 1 }, { unique: true });
MsgCountSchema.index({ guildId: 1, count: -1 });

module.exports = mongoose.models.MsgCount ?? mongoose.model('MsgCount', MsgCountSchema);
