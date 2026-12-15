// models/BotConfig.js  —  Dynamic bot name & activity (per-bot, not per-guild)
'use strict';
const { Schema, model } = require('mongoose');

const botConfigSchema = new Schema({
  key:      { type: String, default: 'global', unique: true },
  botName:  { type: String, default: null },          // null = use config.js default
  botAdmins: { type: [String], default: [] },          // users who may manage the bot in every server
  activity: {
    text:   { type: String, default: null },
    type:   { type: String, default: 'WATCHING' },    // WATCHING PLAYING LISTENING COMPETING
  },
}, { timestamps: true });

module.exports = model('BotConfig', botConfigSchema);
