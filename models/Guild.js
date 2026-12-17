// models/Guild.js  —  Per-Server Configuration
'use strict';

const { Schema, model } = require('mongoose');

const guildSchema = new Schema({
  guildId:         { type: String, required: true, unique: true, index: true },
  prefix:          { type: String, default: null },
  modRoleId:       { type: String, default: null },
  logChannelId:    { type: String, default: null },   // mod-log channel
  gwyLogChannelId: { type: String, default: null },   // giveaway-log channel
  gwyManagerRoleId:{ type: String, default: null },   // giveaway manager role
  xpManagerRoleId: { type: String, default: null },   // xp manager role (can add/remove/reset xp)
  levelChannelId:  { type: String, default: null },   // level-up announcement channel
  muteRoleId:      { type: String, default: null },
  color:           { type: Number, default: 0x5865F2 },

  // ── Delegated command permissions (set from the dashboard) ────────────────
  // action name -> role IDs allowed to run it, e.g. { ban: ['123'], lock: ['456'] }
  // If an action has roles here, ONLY those roles (+ Administrator/owner) can use it.
  // If it has none, the legacy modRoleId is used as the fallback.
  commandPerms:    { type: Map, of: [String], default: {} },

  // ── Dyno-style modules (validated by config/modules.js) ──────────────────
  leftAt:          { type: Date, default: null },                    // set when the bot is removed; data purged after 30 days
  modules:         { type: Map, of: Boolean, default: {} },          // module key -> enabled
  managerRoleIds:  [{ type: String }],                               // roles that may use the dashboard
  moderation:      { type: Schema.Types.Mixed, default: {} },
  automod:         { type: Schema.Types.Mixed, default: {} },
  autoroles:       { type: Schema.Types.Mixed, default: {} },
  antiraid:        { type: Schema.Types.Mixed, default: {} },
  customcmds:      { type: Schema.Types.Mixed, default: {} },
  autoresponder:   { type: Schema.Types.Mixed, default: {} },
  welcome:         { type: Schema.Types.Mixed, default: {} },
  logging:         { type: Schema.Types.Mixed, default: {} },
  // command name -> { enabled, deniedRoleIds, allowedRoleIds, allowedChannelIds, deniedChannelIds }
  commandSettings: { type: Schema.Types.Mixed, default: {} },

  // ── Channels where XP is awarded ──────────────────────────────────────────
  xpChannelIds: [{ type: String }],

  // ── Channels where messages are counted (independent from XP channels) ────
  msgCountChannelIds: [{ type: String }],

  // ── Giveaway bonus-entry roles ────────────────────────────────────────────
  gwyRoles: [
    {
      _id:     false,
      roleId:  { type: String, required: true },
      entries: { type: Number, default: 2 },
      label:   { type: String, default: '' },
    },
  ],
  gwyBonusEnabled:    { type: Boolean, default: true },   // master switch for bonus-entry roles
  gwyBlacklistRoleId: { type: String, default: null },    // server-wide: this role can never enter giveaways
  botAdminRoleId:     { type: String, default: null },    // role with full bot-management rights
  msgChannelIds:      { type: [String], default: [] },    // channels where the minimum 3-word message counter runs

  // ── XP multipliers per role ────────────────────────────────────────────────
  xpMultipliers: [
    {
      roleId:     { type: String, required: true },
      multiplier: { type: Number, default: 1.5 },
    },
  ],

  // ── Level-up role rewards ─────────────────────────────────────────────────
  // When a member reaches `level`, they are automatically assigned `roleId`.
  levelRoles: [
    {
      level:  { type: Number, required: true },
      roleId: { type: String, required: true },
    },
  ],
}, { timestamps: true });

require('../utils/guildSync').attach(guildSchema, 'config');
module.exports = model('Guild', guildSchema);
