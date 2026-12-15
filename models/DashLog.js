'use strict';
const { Schema, model } = require('mongoose');
// Dyno-style "Recent Activity": who changed what on the dashboard. Auto-deleted after 90 days.
const s = new Schema({
  guildId: { type: String, index: true, required: true },
  actor:   { type: String, required: true },       // "Name (discord)" or "key: label"
  actorId: { type: String, default: null },
  action:  { type: String, required: true },
  at:      { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
});
module.exports = model('DashLog', s);
