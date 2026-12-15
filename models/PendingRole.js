'use strict';
const { Schema, model } = require('mongoose');
// Delayed autoroles. Processed by schedulers/expiry.js
module.exports = model('PendingRole', new Schema({
  guildId: { type: String, required: true, index: true },
  userId:  { type: String, required: true },
  roleId:  { type: String, required: true },
  runAt:   { type: Date,   required: true, index: true },
}));
