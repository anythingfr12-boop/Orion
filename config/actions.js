// ─────────────────────────────────────────────────────────────────────────────
//   config/actions.js — Registry of every delegatable bot action
//
//   Each key is a command name. `target: true` means the command acts on a
//   specific member, so the role-hierarchy gate runs for it as well.
//   The dashboard reads this file to build the permission matrix.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const ACTIONS = {
  // ── Member actions (hierarchy enforced) ───────────────────────────────────
  ban:       { category: 'Moderation', label: 'Ban',        desc: 'Ban a member',                     target: true  },
  tempban:   { category: 'Moderation', label: 'Temp Ban',   desc: 'Ban a member for a set duration',  target: true  },
  softban:   { category: 'Moderation', label: 'Soft Ban',   desc: 'Ban + unban to purge messages',    target: true  },
  kick:      { category: 'Moderation', label: 'Kick',       desc: 'Kick a member',                    target: true  },
  mute:      { category: 'Moderation', label: 'Mute',       desc: 'Mute a member (optionally timed)', target: true  },
  unmute:    { category: 'Moderation', label: 'Unmute',     desc: 'Unmute a member',                  target: true  },
  warn:      { category: 'Moderation', label: 'Warn',       desc: 'Warn a member',                    target: true  },
  modnick:   { category: 'Moderation', label: 'Mod Nick',   desc: 'Change / moderate a nickname',     target: true  },
  vckick:    { category: 'Moderation', label: 'VC Kick',    desc: 'Disconnect a member from voice',   target: true  },

  // ── Records (no hierarchy – bookkeeping only) ─────────────────────────────
  unban:     { category: 'Records',    label: 'Unban',      desc: 'Unban a user',                     target: false },
  note:      { category: 'Records',    label: 'Note',       desc: 'Add a staff note to a member',     target: false },
  warnings:  { category: 'Records',    label: 'Warnings',   desc: 'View a member\'s warnings',        target: false },
  clearwarns:{ category: 'Records',    label: 'Clear Warns',desc: 'Clear a member\'s warnings',       target: false },
  modlogs:   { category: 'Records',    label: 'Mod Logs',   desc: 'View a member\'s mod history',     target: false },

  // ── Channel actions ───────────────────────────────────────────────────────
  clear:     { category: 'Channels',   label: 'Clear',      desc: 'Bulk delete messages',             target: false },
  lock:      { category: 'Channels',   label: 'Lock',       desc: 'Lock a channel',                   target: false },
  unlock:    { category: 'Channels',   label: 'Unlock',     desc: 'Unlock a channel',                 target: false },
  hide:      { category: 'Channels',   label: 'Hide',       desc: 'Hide a channel',                   target: false },
  unhide:    { category: 'Channels',   label: 'Unhide',     desc: 'Unhide a channel',                 target: false },
  slowmode:  { category: 'Channels',   label: 'Slowmode',   desc: 'Set channel slowmode',             target: false },
  nuke:      { category: 'Channels',   label: 'Nuke',       desc: 'Clone + delete a channel',         target: false },

  // ── Tickets ───────────────────────────────────────────────────────────────
  ticketpanel: { category: 'Tickets',  label: 'Ticket Panel', desc: 'Post / refresh the ticket panel', target: false },
};

const CATEGORIES = [...new Set(Object.values(ACTIONS).map(a => a.category))];

module.exports = { ACTIONS, CATEGORIES };
