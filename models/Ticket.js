// models/Ticket.js
'use strict';
const { Schema, model } = require('mongoose');

const ticketSchema = new Schema({
  guildId:      { type: String, required: true, index: true },
  channelId:    { type: String, required: true, unique: true },
  ownerId:      { type: String, required: true },
  claimedBy:    { type: String, default: null },
  closedBy:     { type: String, default: null },
  closedAt:     { type: Date,   default: null },
  type:         { type: String, default: 'support' },
  ticketNumber: { type: Number, required: true },
  status:       { type: String, default: 'open' },   // open | claimed | closed
  staffRoleId:  { type: String, default: null },     // snapshot of panel's staffRoleId at open time
  adminRoleId:  { type: String, default: null },     // snapshot of panel's adminRoleId at open time
}, { timestamps: true });

ticketSchema.index({ guildId: 1, ticketNumber: 1 });

// ── Ticket Panel Config (per guild) ──────────────────────────────────────────
const ticketPanelSchema = new Schema({
  guildId:        { type: String, required: true, unique: true },
  panelChannelId: { type: String, default: null },
  panelMessageId: { type: String, default: null },
  logChannelId:   { type: String, default: null },
  staffRoleId:    { type: String, default: null },
  adminRoleId:    { type: String, default: null },
  categoryId:     { type: String, default: null },
  panelTitle:     { type: String, default: 'Support Center' },
  panelDesc:      { type: String, default: 'Click a button below to open a ticket.' },
  panelGifUrl:    { type: String, default: null },
  ticketCounter:  { type: Number, default: 0 },
  maxPerUser:     { type: Number, default: 1, min: 1, max: 10 },
  mode:           { type: String, default: 'buttons', enum: ['buttons', 'select'] },
  panelColor:     { type: String, default: null },        // '#rrggbb'

  // ── Fully configurable ticket types (buttons / dropdown options) ─────────
  // Empty = the 5 legacy defaults (support/donate/partner/report/other).
  types: [{
    _id:            false,
    key:            { type: String, required: true },   // slug, used in custom IDs + channel names
    label:          { type: String, required: true, maxlength: 80 },
    emoji:          { type: String, default: null },
    style:          { type: String, default: 'Primary', enum: ['Primary', 'Secondary', 'Success', 'Danger'] },
    description:    { type: String, default: '', maxlength: 100 },
    welcomeMessage: { type: String, default: '', maxlength: 512 },
    staffRoleId:    { type: String, default: null },    // overrides panel staff role
    categoryId:     { type: String, default: null },    // overrides panel category
  }],

  messages: {
    support: { type: String, default: 'Welcome! A staff member will be with you shortly.' },
    donate:  { type: String, default: 'Thank you for your interest in donating!' },
    partner: { type: String, default: 'Thank you for your partnership inquiry!' },
    report:  { type: String, default: 'Please describe what happened and we will investigate.' },
    other:   { type: String, default: 'Please describe your issue and we will help you.' },
  },
}, { timestamps: true });

require('../utils/guildSync').attach(ticketPanelSchema, 'tickets');
module.exports = {
  Ticket:      model('Ticket',      ticketSchema),
  TicketPanel: model('TicketPanel', ticketPanelSchema),
};
