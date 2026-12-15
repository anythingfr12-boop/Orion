'use strict';
const { Schema, model } = require('mongoose');
// Owner-issued dashboard credentials. The password itself is NEVER stored — only a scrypt hash.
const s = new Schema({
  userId:       { type: String, required: true, index: true },   // Discord ID the key was issued to (the "username")
  label:        { type: String, default: '' },
  guildIds:     [{ type: String }],                              // guilds the holder may manage
  hash:         { type: String, required: true },
  salt:         { type: String, required: true },
  grantedBy:    { type: String, required: true },
  expiresAt:    { type: Date,   required: true },
  revoked:      { type: Boolean, default: false, index: true },
  revokedAt:    { type: Date,   default: null },
  revokedBy:    { type: String, default: null },
  failedAttempts: { type: Number, default: 0 },
  lockedUntil:  { type: Date,   default: null },
  loginCount:   { type: Number, default: 0 },
  lastLoginAt:  { type: Date,   default: null },
  lastLoginIp:  { type: String, default: null },
}, { timestamps: true });
module.exports = model('AccessKey', s);
