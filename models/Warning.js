// ─────────────────────────────────────────────
//   models/Warning.js — Mod Warning Records
// ─────────────────────────────────────────────
'use strict';

const { Schema, model } = require('mongoose');

const warningSchema = new Schema({
  guildId:     { type: String, required: true, index: true },
  userId:      { type: String, required: true, index: true },
  moderatorId: { type: String, required: true },
  reason:      { type: String, required: true },
  active:      { type: Boolean, default: true },
  // type differentiates warns from notes, bans, kicks, etc.
  type:        { type: String, default: 'warn', enum: ['warn', 'note', 'ban', 'kick', 'mute', 'tempban', 'softban'] },
  // expiresAt used for temp bans
  expiresAt:   { type: Date, default: null },
}, { timestamps: true });

warningSchema.index({ guildId: 1, userId: 1 });

module.exports = model('Warning', warningSchema);
