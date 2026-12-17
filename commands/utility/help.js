'use strict';
const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, MessageFlags,
} = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg = require('../../config/config');
const { isOwner } = require('../../utils/owners');

const E = cfg.EMOJIS;

// ── Full command catalog ────────────────────────────────────────────────────
const CATEGORIES = {
  moderation: {
    label: 'Moderation',
    emoji: E.mod,
    color: 0xFF6B6B,
    description: 'Server moderation tools — ban, kick, mute, warn, nuke and more.',
    commands: [
      { name: 'ban',       emoji: E.ban,      desc: 'Permanently ban a member.', usage: '/ban <user> <reason> [days]', prefix: '!ban <@user> [reason]', args: '`<user>` — Member to ban\n`<reason>` — Reason\n`[days]` — Delete message history (0–7)', perms: 'Mod Role / Admin' },
      { name: 'tempban',   emoji: E.ban,      desc: 'Temporarily ban a member for a set duration.', usage: '/tempban <user> <duration> <reason>', prefix: '!tempban <@user> <duration> [reason]', args: '`<user>` — Member\n`<duration>` — e.g. `10m`, `2h`, `1d`, `1w`\n`<reason>` — Reason', perms: 'Mod Role / Admin' },
      { name: 'softban',   emoji: E.ban,      desc: 'Softban — ban+unban to purge messages without a permanent ban.', usage: '/softban <user> <reason> [days]', prefix: '!softban <@user> [reason]', args: '`<user>` — Member\n`<reason>` — Reason\n`[days]` — Days to purge (1–7)', perms: 'Mod Role / Admin' },
      { name: 'unban',     emoji: E.unban,    desc: 'Unban a previously banned user by ID.', usage: '/unban <user_id> [reason]', prefix: '!unban <user_id>', args: '`<user_id>` — Discord ID of banned user', perms: 'Mod Role / Admin' },
      { name: 'kick',      emoji: E.kick,     desc: 'Kick a member from the server.', usage: '/kick <user> <reason>', prefix: '!kick <@user> [reason]', args: '`<user>` — Member to kick\n`<reason>` — Reason', perms: 'Mod Role / Admin' },
      { name: 'mute',      emoji: E.mute,     desc: 'Mute a member (temporarily or permanently).', usage: '/mute <user> <reason> [duration]', prefix: '!mute <@user> [reason]', args: '`<user>` — Member\n`<reason>` — Reason\n`[duration]` — e.g. `10m`, `1h`', perms: 'Mod Role / Admin' },
      { name: 'unmute',    emoji: E.unmute,   desc: 'Unmute a muted member.', usage: '/unmute <user> [reason]', prefix: '!unmute <@user>', args: '`<user>` — Member to unmute', perms: 'Mod Role / Admin' },
      { name: 'warn',      emoji: E.warn_mod, desc: 'Issue a warning to a member.', usage: '/warn <user> <reason>', prefix: '!warn <@user> <reason>', args: '`<user>` — Member\n`<reason>` — Reason', perms: 'Mod Role / Admin' },
      { name: 'warnings',  emoji: E.warn_mod, desc: 'View active warnings for a member.', usage: '/warnings <user>', prefix: '!warnings <@user>', args: '`<user>` — Member to check', perms: 'Mod Role / Admin' },
      { name: 'clearwarns',emoji: E.clearwarn,desc: 'Clear all or a specific warning.', usage: '/clearwarns <user> [warning_id]', prefix: '!clearwarns <@user>', args: '`<user>` — Member\n`[warning_id]` — Specific ID (omit for all)', perms: 'Mod Role / Admin' },
      { name: 'modlogs',   emoji: E.mod,      desc: 'View full moderation history (warns, bans, kicks, notes).', usage: '/modlogs <user> [type]', prefix: '!modlogs <@user>', args: '`<user>` — Member\n`[type]` — `warn`, `note`, `ban`, `kick`, `mute`, `tempban`, `softban` or `all`', perms: 'Mod Role / Admin' },
      { name: 'note',      emoji: E.pencil,   desc: 'Add a private staff note to a member\'s record.', usage: '/note <user> <note>', prefix: '!note <@user> <text>', args: '`<user>` — Member\n`<note>` — Note content', perms: 'Mod Role / Admin' },
      { name: 'modnick',   emoji: E.pencil,   desc: 'Force-change or clear a member\'s nickname.', usage: '/modnick <user> [nickname]', prefix: '!modnick <@user> [new name]', args: '`<user>` — Member\n`[nickname]` — New nick (leave blank to clear)', perms: 'Mod Role / Admin' },
      { name: 'vckick',    emoji: E.mute,     desc: 'Disconnect a member from their voice channel.', usage: '/vckick <user> [reason]', prefix: '!vckick <@user> [reason]', args: '`<user>` — Member in voice\n`[reason]` — Optional reason', perms: 'Mod Role / Admin' },
      { name: 'nuke',      emoji: E.delete,   desc: 'Nuke a channel — clone and delete it, wiping all messages.', usage: '/nuke [channel]', prefix: '!nuke [#channel]', args: '`[channel]` — Channel to nuke (default: current)', perms: 'Mod Role / Admin' },
      { name: 'clear',     emoji: E.delete,   desc: 'Bulk delete messages.', usage: '/clear <amount> [user]', prefix: '!clear <amount>', args: '`<amount>` — 1–100\n`[user]` — Only delete from this user', perms: 'Mod Role / Admin' },
      { name: 'lock',      emoji: E.lock,     desc: 'Lock a channel (no one can send).', usage: '/lock [channel] [reason]', prefix: '!lock', args: '`[channel]` — Default: current', perms: 'Mod Role / Admin' },
      { name: 'unlock',    emoji: E.unlock,   desc: 'Unlock a locked channel.', usage: '/unlock [channel] [reason]', prefix: '!unlock', args: '`[channel]` — Default: current', perms: 'Mod Role / Admin' },
      { name: 'hide',      emoji: E.hide,     desc: 'Hide a channel from @everyone.', usage: '/hide [channel]', prefix: '!hide', args: '`[channel]` — Default: current', perms: 'Mod Role / Admin' },
      { name: 'unhide',    emoji: E.unhide,   desc: 'Unhide a hidden channel.', usage: '/unhide [channel]', prefix: '!unhide', args: '`[channel]` — Default: current', perms: 'Mod Role / Admin' },
      { name: 'slowmode',  emoji: E.clock,    desc: 'Set slowmode on a channel.', usage: '/slowmode <seconds>', prefix: '!slowmode <seconds>', args: '`<seconds>` — 0 to disable, max 21600', perms: 'Mod Role / Admin' },
    ],
  },

  giveaway: {
    label: 'Giveaway',
    emoji: E.giveaway,
    color: 0xF47FFF,
    description: 'Create and manage giveaways with role bonus entries.',
    commands: [
      { name: 'gstart',   emoji: E.giveaway, desc: 'Start a new giveaway.', usage: '/gstart <prize> <duration> [winners]', prefix: '!gstart <duration> <winners> <prize>', args: '`<prize>` — Prize name\n`<duration>` — e.g. `1h`, `30m`, `2d`\n`[winners]` — Number (default 1)', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'gend',     emoji: E.trophy,   desc: 'Force-end an active giveaway.', usage: '/gend <message_id>', prefix: '!gend <message_id>', args: '`<message_id>` — Giveaway embed ID', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'greroll',  emoji: E.crown,    desc: 'Reroll winner(s) for an ended giveaway.', usage: '/greroll <message_id> [count]', prefix: '!greroll <message_id>', args: '`<message_id>` — Giveaway ID\n`[count]` — Winners to redraw', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'glist',    emoji: E.sparkle,  desc: 'List all active giveaways.', usage: '/glist', prefix: '!glist', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'gdrop', emoji: E.gift, desc: 'Drop a quick giveaway (max 10 min) — winners are drawn from everyone who joins.', usage: '/gdrop <prize> <duration> [winners] [times] [min_messages]', prefix: '!gdrop <duration> <prize> [winners] [times]', args: '`<prize>` — What you are dropping\n`<duration>` — e.g. `30s`, `2m`, `5m` (max 10m)\n`[winners]` — Default 1\n`[times]` — Repeat the drop N times\n`[min_messages]` — Messages required in this channel after the drop starts\nAlso: `[donor]` `[ping_role]` `[required_role]`', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'gpause', emoji: E.paused, desc: 'Pause an active giveaway (no entries while paused).', usage: '/gpause <message_id>', prefix: '!gpause <message_id>', args: '`<message_id>` — Giveaway message ID', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'gresume', emoji: E.gwy_enter, desc: 'Resume a paused giveaway.', usage: '/gresume <message_id>', prefix: '!gresume <message_id>', args: '`<message_id>` — Giveaway message ID', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'ginfo', emoji: E.info, desc: 'Show detailed info about a giveaway.', usage: '/ginfo <message_id>', prefix: '!ginfo <message_id>', args: '`<message_id>` — Giveaway message ID', perms: 'None (everyone)' },
      { name: 'gcheck', emoji: E.members, desc: 'Check participants, entries and requirement eligibility.', usage: '/gcheck <message_id> [user] [eligibility]', prefix: '!gcheck <message_id> [@user]', args: '`<message_id>` — Giveaway message ID\n`[user]` — Check one member\n`[eligibility]` — Show requirement eligibility for top participants (slower)', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'gstats', emoji: E.rank, desc: 'Show giveaway statistics for this server.', usage: '/gstats', prefix: '!gstats', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'gdelete', emoji: E.delete, desc: 'Delete a giveaway record (also tries to delete its message).', usage: '/gdelete <message_id>', prefix: '!gdelete <message_id>', args: '`<message_id>` — Giveaway message ID', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'gwyedit', emoji: E.edit, desc: 'Edit a live giveaway — the embed updates instantly.', usage: '/gwyedit [message_id] [prize] [duration] [winners] …', prefix: 'Slash command only', args: '`[message_id]` — Default: newest active giveaway in this channel\n`[duration]` — Time left from now (`2h`) or `+30m` / `-10m`\nAlso: description, banner, donor, required/blacklist role, min account/server age, min messages, bonus roles, auto-reroll, `[clear]`', perms: 'Giveaway Manager / Mod / Admin' },
    ],
  },

  messages: {
    label: 'Message Counter',
    emoji: E.messages,
    color: 0x1ABC9C,
    description: 'Counts clean messages with at least 3 words — daily and all-time leaderboards.',
    commands: [
      { name: 'msg', emoji: E.messages, desc: 'Show your (or someone\'s) counted messages.', usage: '/msg [user]', prefix: '!msg [@user]', args: '`[user]` — Defaults to yourself', perms: 'None (everyone)' },
      { name: 'msglb', emoji: E.trophy, desc: 'Message leaderboard — daily (resets 12:00 AM IST) or all-time.', usage: '/msglb [type] [page]', prefix: '!msglb [type] [page]', args: '`[type]` — daily or all-time board\n`[page]` — Page number', perms: 'None (everyone)' },
      { name: 'msgchannel', emoji: E.channel, desc: 'Set the channels where messages with at least 3 words are counted.', usage: '/msgchannel <add|remove|list|clear> [channel]', prefix: '!msgchannel <add|remove|list|clear> [#channel]', args: '`add/remove` + channel · `list` · `clear`', perms: 'Administrator' },
      { name: 'msgincrease', emoji: E.levelup, desc: 'Add to a member\'s counted messages.', usage: '/msgincrease <user> [amount]', prefix: '!msgincrease <@user> [amount]', args: '`<user>` — Member\n`[amount]` — Default 1', perms: 'Giveaway Manager / Mod / Admin' },
      { name: 'msgdecrease', emoji: E.delete, desc: 'Remove from a member\'s counted messages.', usage: '/msgdecrease <user> [amount]', prefix: '!msgdecrease <@user> [amount]', args: '`<user>` — Member\n`[amount]` — Default 1', perms: 'Giveaway Manager / Mod / Admin' },
    ],
  },

  xp: {
    label: 'XP & Levels',
    emoji: E.xp,
    color: 0x43B581,
    description: 'XP system — earn XP by chatting, level up and compete.',
    commands: [
      { name: 'rank',            emoji: E.rank,     desc: 'View your XP rank card.', usage: '/rank [user]', prefix: '!rank [@user]', args: '`[user]` — Defaults to yourself', perms: 'None (everyone)' },
      { name: 'leaderboard',     emoji: E.trophy,   desc: 'View the all-time XP leaderboard.', usage: '/leaderboard', prefix: '!leaderboard', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'weeklylb',        emoji: E.sparkle,  desc: 'View the weekly XP leaderboard.', usage: '/weeklylb', prefix: '!weeklylb', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'dailylb',         emoji: E.fire,     desc: 'View the daily XP leaderboard.', usage: '/dailylb', prefix: '!dailylb', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'multipliers',     emoji: E.sparkle,  desc: 'View all XP role multipliers set for this server.', usage: '/multipliers', prefix: '!multipliers', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'xpconfig',        emoji: E.config,   desc: 'View the full XP configuration for this server.', usage: '/xpconfig', prefix: '!xpconfig', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'addxp',           emoji: E.xp,       desc: 'Add XP to a member.', usage: '/addxp <user> <amount>', prefix: '!addxp <@user> <amount>', args: '`<user>` — Target\n`<amount>` — 1–100,000', perms: 'XP Manager / Mod / Admin' },
      { name: 'removexp',        emoji: E.star,     desc: 'Remove XP from a member.', usage: '/removexp <user> <amount>', prefix: '!removexp <@user> <amount>', args: '`<user>` — Target\n`<amount>` — 1–100,000', perms: 'XP Manager / Mod / Admin' },
      { name: 'setlevel',        emoji: E.levelup,  desc: 'Set a member\'s level directly.', usage: '/setlevel <user> <level>', prefix: '!setlevel <@user> <level>', args: '`<user>` — Target\n`<level>` — 0–500', perms: 'XP Manager / Mod / Admin' },
      { name: 'resetxp',         emoji: E.clock,    desc: 'Reset all XP for a member.', usage: '/resetxp <user>', prefix: '!resetxp <@user>', args: '`<user>` — Member to fully reset', perms: 'XP Manager / Mod / Admin' },
      { name: 'resetusermsg',    emoji: E.messages, desc: 'Reset message count for a member.', usage: '/resetusermsg <user> [all|daily|weekly]', prefix: '!resetusermsg <@user> [type]', args: '`<user>` — Target\n`[type]` — `all`, `daily`, `weekly`', perms: 'XP Manager / Mod / Admin' },
      { name: 'resetallmsg',     emoji: E.delete,   desc: 'Reset ALL members\' total message counts.', usage: '/resetallmsg', prefix: '!resetallmsg', args: 'No arguments.', perms: 'Administrator' },
      { name: 'resetalldailymsg',emoji: E.fire,     desc: 'Reset ALL members\' daily message counts.', usage: '/resetalldailymsg', prefix: '!resetalldailymsg', args: 'No arguments.', perms: 'Administrator' },
      { name: 'resetdaily',      emoji: E.clock,    desc: 'Manually reset all daily XP.', usage: '/resetdaily', prefix: '!resetdaily', args: 'No arguments.', perms: 'Administrator' },
      { name: 'resetweekly',     emoji: E.clock,    desc: 'Manually reset all weekly XP.', usage: '/resetweekly', prefix: '!resetweekly', args: 'No arguments.', perms: 'Administrator' },
    ],
  },

  ticket: {
    label: 'Tickets',
    emoji: E.ticket,
    color: 0x00B0F4,
    description: 'Ticket system — support, donations, partnerships and more.',
    commands: [
      { name: 'ticketpanel',   emoji: E.ticket,      desc: 'Post or refresh the ticket panel.', usage: '/ticketpanel <channel>', prefix: '!ticketpanel <#channel>', args: '`<channel>` — Where to post the panel', perms: 'Administrator' },
      { name: 'ticketmessage', emoji: E.pencil,      desc: 'Set the welcome message for a ticket type.', usage: '/ticketmessage <type> <message>', prefix: '!ticketmessage <type> <msg>', args: '`<type>` — `support`, `donate`, `partner`, `report`, `other`', perms: 'Administrator' },
      { name: 'ticketadd',     emoji: E.add_user,    desc: 'Add a user to a ticket.', usage: '/ticketadd <user>', prefix: '!ticketadd <@user>', args: '`<user>` — User to add', perms: 'Mod / Staff' },
      { name: 'ticketremove',  emoji: E.remove_user, desc: 'Remove a user from a ticket.', usage: '/ticketremove <user>', prefix: '!ticketremove <@user>', args: '`<user>` — User to remove', perms: 'Mod / Staff' },
      { name: 'ticketrename',  emoji: E.rename,      desc: 'Rename a ticket channel.', usage: '/ticketrename <name>', prefix: '!ticketrename <name>', args: '`<name>` — New channel name', perms: 'Mod / Staff' },
    ],
  },

  config: {
    label: 'Configuration',
    emoji: E.config,
    color: 0xEB459E,
    description: 'Configure the bot — prefix, roles, channels, log and more.',
    commands: [
      { name: 'setprefix',      emoji: E.config,  desc: 'Change the bot prefix.', usage: '/setprefix <prefix>', prefix: '!setprefix <new>', args: '`<prefix>` — 1–5 characters', perms: 'Administrator' },
      { name: 'setmodrole',     emoji: E.shield,  desc: 'Set the Moderator role.', usage: '/setmodrole <role>', prefix: '!setmodrole <@role>', args: '`<role>` — The mod role', perms: 'Administrator' },
      { name: 'setxpmanager',   emoji: E.xp,      desc: 'Set the XP Manager role (can add/remove/reset XP).', usage: '/setxpmanager [role]', prefix: '!setxpmanager [@role]', args: '`[role]` — XP Manager role (omit to clear)', perms: 'Administrator' },
      { name: 'setlogchannel',  emoji: E.log,     desc: 'Set the mod-log channel.', usage: '/setlogchannel <channel>', prefix: '!setlogchannel <#channel>', args: '`<channel>` — Log channel', perms: 'Administrator' },
      { name: 'setxpchannel',   emoji: E.xp,      desc: 'Set which channels award XP.', usage: '/setxpchannel <add|remove|clear|list> [channel]', prefix: '!setxpchannel <action> [#ch]', args: '`add/remove/clear/list` + optional channel', perms: 'Administrator' },
      { name: 'setmsgchannel',  emoji: E.messages,desc: 'Set which channels count toward message count.', usage: '/setmsgchannel <add|remove|clear|list> [channel]', prefix: '!setmsgchannel <action> [#ch]', args: '`add/remove/clear/list` + optional channel\nIndependent from XP channels', perms: 'Administrator' },
      { name: 'setxpmultiplier',emoji: E.xp,      desc: 'Set an XP multiplier for a role.', usage: '/setxpmultiplier <role> <multiplier>', prefix: '!setxpmultiplier <@role> <mult>', args: '`<role>` — Role\n`<multiplier>` — e.g. `2` = double XP', perms: 'Administrator' },
      { name: 'setlevelchannel',emoji: E.levelup, desc: 'Set the level-up announcement channel.', usage: '/setlevelchannel [channel]', prefix: '!setlevelchannel [#ch]', args: '`[channel]` — Omit to reset to current channel', perms: 'Administrator' },
      { name: 'setlevelrole',   emoji: E.reward,  desc: 'Award a role at a specific level.', usage: '/setlevelrole <set|remove|list> [level] [role]', prefix: '!setlevelrole <action>', args: '`set <level> <@role>` / `remove <level>` / `list`', perms: 'Administrator' },
      { name: 'setgwyroles',    emoji: E.giveaway,desc: 'Set giveaway bonus entry roles.', usage: '/setgwyroles <role> <entries>', prefix: '!setgwyroles <@role> <entries>', args: '`<role>` — Role\n`<entries>` — Bonus entries', perms: 'Administrator' },
      { name: 'setgwymanager',  emoji: E.giveaway,desc: 'Set the Giveaway Manager role.', usage: '/setgwymanager [role]', prefix: '!setgwymanager [@role]', args: '`[role]` — Omit to clear', perms: 'Administrator' },
      { name: 'setgwylog',      emoji: E.gwy_log, desc: 'Set the giveaway log channel.', usage: '/setgwylog [channel]', prefix: '!setgwylog [#ch]', args: '`[channel]` — Omit to clear', perms: 'Administrator' },
      { name: 'setbotname',     emoji: E.robot,   desc: 'Change the bot\'s display name.', usage: '/setbotname <name>', prefix: '!setbotname <name>', args: '`<name>` — New bot name', perms: 'Administrator' },
      { name: 'setactivity',    emoji: E.sparkle, desc: 'Set the bot\'s activity status.', usage: '/setactivity <type> <text>', prefix: '!setactivity <type> <text>', args: '`WATCHING / PLAYING / LISTENING / COMPETING`', perms: 'Administrator' },
      { name: 'setgwyblacklist', emoji: E.ban, desc: 'Set a role that can never enter any giveaway (server-wide).', usage: '/setgwyblacklist [role] [role_id] [clear]', prefix: '!setgwyblacklist <@role|roleID|none>', args: '`[role]` — Blacklisted role\n`[clear]` — Remove it', perms: 'Administrator' },
      { name: 'setroleicon', emoji: E.role, desc: 'Set a role\'s icon from an emoji (needs Boost Level 2).', usage: '/setroleicon <role> <emoji>', prefix: '!setroleicon <@role|roleID> <emoji>', args: '`<role>` — Role\n`<emoji>` — Unicode/custom emoji, or `none` to remove', perms: 'Administrator' },
      { name: 'setbotadmin', emoji: E.owner, desc: 'Manage bot-level admins.', usage: '/setbotadmin <add|remove|list> [user]', prefix: '!setbotadmin <add|remove|list> [@user]', args: '`add/remove` + user · `list`', perms: 'Bot owner', ownerOnly: true },
      { name: 'dashboard', emoji: E.shield, desc: 'Get the link to this server\'s web dashboard.', usage: '/dashboard', prefix: '!dashboard', args: 'No arguments.', perms: 'Manage Server / Dashboard Manager role' },
      { name: 'deletedata', emoji: E.delete, desc: 'Permanently delete ALL data stored about this server.', usage: '/deletedata', prefix: 'Slash command only', args: 'Asks for confirmation first.', perms: 'Server owner / Administrator' },
      { name: 'deploy', emoji: E.config, desc: 'Re-register the slash commands.', usage: '/deploy [scope]', prefix: '!deploy [guild|global]', args: '`[scope]` — this server (instant) or global (up to 1 hour)', perms: 'Bot owner', ownerOnly: true },
      { name: 'access', emoji: E.owner, desc: 'Manage exclusive dashboard access keys.', usage: '/access <grant|list|count|revoke>', prefix: 'Slash command only', args: '`grant <user> [days] [scope] [label] [dm]` · `list` (revoke buttons) · `count` · `revoke <user>`', perms: 'Bot owner', ownerOnly: true },
    ],
  },

  utility: {
    label: 'Utility',
    emoji: E.help,
    color: 0x6C5CE7,
    description: 'General utility — user/server info, embed builder, snipe, and more.',
    commands: [
      { name: 'help',         emoji: E.help,    desc: 'Show this help menu.', usage: '/help', prefix: '!help', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'ping',         emoji: E.ping,    desc: 'Check bot latency.', usage: '/ping', prefix: '!ping', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'botinfo',      emoji: E.robot,   desc: 'View bot statistics (servers, uptime, memory, etc.).', usage: '/botinfo', prefix: '!botinfo', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'userinfo',     emoji: E.user,    desc: 'View detailed info about a user.', usage: '/userinfo [user]', prefix: '!userinfo [@user]', args: '`[user]` — Defaults to yourself', perms: 'None (everyone)' },
      { name: 'serverinfo',   emoji: E.server,  desc: 'View detailed server info.', usage: '/serverinfo', prefix: '!serverinfo', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'membercount',  emoji: E.members, desc: 'View member count breakdown.', usage: '/membercount', prefix: '!membercount', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'roleinfo',     emoji: E.role,    desc: 'View detailed info about a role.', usage: '/roleinfo <role>', prefix: '!roleinfo <@role>', args: '`<role>` — Role to inspect', perms: 'None (everyone)' },
      { name: 'channelinfo',  emoji: E.channel, desc: 'View detailed info about a channel.', usage: '/channelinfo [channel]', prefix: '!channelinfo [#ch]', args: '`[channel]` — Defaults to current', perms: 'None (everyone)' },
      { name: 'avatar',       emoji: E.avatar,  desc: 'View the full-size avatar of a user.', usage: '/avatar [user]', prefix: '!avatar [@user]', args: '`[user]` — Defaults to yourself', perms: 'None (everyone)' },
      { name: 'snipe',        emoji: E.delete,  desc: 'Show the last deleted message in this channel.', usage: '/snipe', prefix: '!snipe', args: 'No arguments. Cache lasts 10 minutes.', perms: 'None (everyone)' },
      { name: 'editsnipe',    emoji: E.edit,    desc: 'Show the last edited message (before edit).', usage: '/editsnipe', prefix: '!editsnipe', args: 'No arguments. Cache lasts 10 minutes.', perms: 'None (everyone)' },
      { name: 'embedbuilder', emoji: E.pencil,  desc: 'Interactive embed builder — build, preview and send custom embeds.', usage: '/embedbuilder <channel>', prefix: '!embedbuilder <#channel>', args: '`<channel>` — Target channel\nSupports: title, description, hex color, author, footer, image/GIF, thumbnail, and 25 fields. Server emojis `<a:name:ID>` work natively.', perms: 'None (everyone)' },
      { name: 'invite', emoji: E.invite, desc: 'Get the bot invite, support server and dashboard links.', usage: '/invite', prefix: '!invite', args: 'No arguments.', perms: 'None (everyone)' },
      { name: 'privacy', emoji: E.lock, desc: 'See what data the bot stores and how to delete it.', usage: '/privacy', prefix: '!privacy', args: 'No arguments.', perms: 'None (everyone)' },
    ],
  },
};

// ── Helpers ─────────────────────────────────────────────────────────────────
const PAGE_SIZE = 10;

/** Commands in a category that this viewer may see (owner-only ones are hidden from everyone else). */
const visible = (cat, viewerId) => cat.commands.filter(c => !c.ownerOnly || isOwner(viewerId));
const activeCats = viewerId => Object.entries(CATEGORIES).filter(([, c]) => visible(c, viewerId).length);

function entryFromCommand(cmd) {
  const j   = cmd.data.toJSON();
  const fmt = o => (o.required ? `<${o.name}>` : `[${o.name}]`);
  const subs = (j.options ?? []).filter(o => o.type === 1);
  const usage = subs.length
    ? `/${j.name} <${subs.map(s => s.name).join('|')}>`
    : `/${j.name} ${(j.options ?? []).map(fmt).join(' ')}`.trim();
  const args = subs.length
    ? subs.map(s => `\`${s.name}\` — ${s.description}`).join('\n')
    : (j.options ?? []).map(o => `\`${fmt(o)}\` — ${o.description}`).join('\n');
  const noPrefix = cmd.slashOnly || !cmd.executePrefix;
  return {
    name: j.name, emoji: E.help, desc: j.description, usage,
    prefix: noPrefix ? 'Slash command only' : `!${j.name}`, args: args || 'No arguments.',
    perms: j.default_member_permissions && j.default_member_permissions !== '0' ? 'Requires permissions' : 'See command',
  };
}

/** Safety net: any live command that is not in the catalog above is added automatically,
 *  so a new command can never be missing from /help. */
function syncCatalog(client) {
  if (!client?.commands) return;
  const listed = new Set(Object.values(CATEGORIES).flatMap(c => c.commands.map(x => x.name)));
  for (const cmd of client.commands.values()) {
    if (!cmd.data || cmd.hidden || listed.has(cmd.data.name)) continue;
    CATEGORIES[CATEGORIES[cmd.category] ? cmd.category : 'utility'].commands.push(entryFromCommand(cmd));
    listed.add(cmd.data.name);
  }
}

// ── Async prefix fetcher ──────────────────────────────────────────────────────
async function fetchPrefix(guildId) {
  const GuildModel = require('../../models/Guild');
  const g = await GuildModel.findOne({ guildId }, 'prefix').lean();
  return g?.prefix ?? process.env.DEFAULT_PREFIX ?? '!';
}

// ── Home embed ─────────────────────────────────────────────────────────────
function buildHomeEmbed(prefix = '!', viewerId) {
  const cats = activeCats(viewerId);
  const totalCmds = cats.reduce((n, [, c]) => n + visible(c, viewerId).length, 0);
  return Embed.raw(cfg.COLORS.DEFAULT)
    .setTitle(`${E.help}  ${cfg.BOT_NAME}  —  Command Help`)
    .setDescription(
      `${E.sparkle}  Welcome! Select a **category** from the menu below.\n` +
      `${E.info}  Both **\`/slash\`** and **\`${prefix}prefix\`** commands are supported.\n\n` +
      cats.map(([, c]) => `${c.emoji}  **${c.label}** — \`${visible(c, viewerId).length}\` commands\n> ${c.description}`).join('\n\n'),
    )
    .addFields(
      { name: `${E.fire}  Total Commands`, value: `**${totalCmds}**`, inline: true },
      { name: `${E.config}  Prefix`,       value: `\`${prefix}\``,    inline: true },
      { name: `${E.shield}  Dashboard`,    value: '`/dashboard` — configure everything on the web', inline: true },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Use the menu below to explore commands` })
    .setTimestamp();
}

// ── Category embed (paged: PAGE_SIZE commands per page) ───────────────────────
function pageOf(key, page, viewerId) {
  const cat = CATEGORIES[key];
  if (!cat) return null;
  const list  = visible(cat, viewerId);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  page = Math.min(Math.max(0, page | 0), pages - 1);
  return { cat, list, pages, page, slice: list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE) };
}

function buildCategoryEmbed(key, prefix = '!', page = 0, viewerId) {
  const p = pageOf(key, page, viewerId);
  if (!p) return null;
  const desc = p.slice.map(c => `${c.emoji}  **\`/${c.name}\`** — ${c.desc}\n${E.info}  \`${c.usage}\``).join('\n\n');
  return Embed.raw(p.cat.color)
    .setTitle(`${p.cat.emoji}  ${p.cat.label}  Commands${p.pages > 1 ? `  (${p.page + 1}/${p.pages})` : ''}`)
    .setDescription(`${p.cat.description}\n\n${desc}`)
    .setFooter({ text: `${cfg.BOT_NAME}  •  Click a command button for full details  •  Prefix: ${prefix}` })
    .setTimestamp();
}

// ── Single command detail embed ────────────────────────────────────────────
function buildCommandEmbed(cmd, prefix = '!') {
  return Embed.raw(0x5865F2)
    .setTitle(`${cmd.emoji ?? E.help}  Command  —  \`/${cmd.name}\``)
    .setDescription(`> ${cmd.desc}`)
    .addFields(
      { name: `${E.info}  Slash Usage`,    value: `\`\`\`\n${cmd.usage}\n\`\`\``,                             inline: false },
      { name: `${E.config}  Prefix Usage`, value: `\`\`\`\n${cmd.prefix.replace(/^!/, prefix)}\n\`\`\``,      inline: false },
      { name: `${E.sparkle}  Arguments`,   value: (cmd.args || '*No arguments.*').slice(0, 1024),             inline: false },
      { name: `${E.shield}  Permission`,   value: `\`${cmd.perms}\``,                                         inline: true  },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  <required>  [optional]` })
    .setTimestamp();
}

// ── Navigation rows ────────────────────────────────────────────────────────
function buildSelectMenu(activeCat = null, viewerId) {
  const options = activeCats(viewerId).map(([key, cat]) => ({
    label: cat.label,
    description: cat.description.slice(0, 100),
    value: key,
    emoji: cat.emoji.startsWith('<')
      ? { id: cat.emoji.match(/\d+/)?.[0], name: cat.emoji.match(/:([\w_]+):/)?.[1], animated: cat.emoji.startsWith('<a:') }
      : { name: cat.emoji },
    default: activeCat === key,
  }));

  const menu = new StringSelectMenuBuilder()
    .setCustomId('help:cat')
    .setPlaceholder(`Select a category...`)
    .addOptions(options.slice(0, 25).map(o => {
      const opt = { label: o.label, description: o.description, value: o.value, default: o.default };
      try { opt.emoji = o.emoji; } catch (_) {}
      return opt;
    }));

  return new ActionRowBuilder().addComponents(menu);
}

function buildHomeBtn(active = false) {
  return new ButtonBuilder()
    .setCustomId('help:home')
    .setLabel('Home')
    .setStyle(active ? ButtonStyle.Primary : ButtonStyle.Secondary);
}

/** Up to 10 command buttons (2 rows of 5) for the current page. */
function buildCmdButtons(catKey, page, viewerId) {
  const p = pageOf(catKey, page, viewerId);
  if (!p) return [];
  const rows = [];
  for (let i = 0; i < p.slice.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(p.slice.slice(i, i + 5).map(cmd =>
      new ButtonBuilder().setCustomId(`help:cmd:${catKey}:${cmd.name}:${p.page}`).setLabel(`/${cmd.name}`).setStyle(ButtonStyle.Secondary))));
  }
  return rows;
}

/** Prev / Home / Next (Prev & Next only when the category has more than one page). */
function buildNavRow(catKey, page, viewerId) {
  const p = pageOf(catKey, page, viewerId);
  const row = new ActionRowBuilder();
  if (p && p.pages > 1) {
    row.addComponents(new ButtonBuilder().setCustomId(`help:page:${catKey}:${p.page - 1}`).setLabel('Prev').setEmoji(E.nav_prev).setStyle(ButtonStyle.Primary).setDisabled(p.page <= 0));
    row.addComponents(buildHomeBtn());
    row.addComponents(new ButtonBuilder().setCustomId(`help:page:${catKey}:${p.page + 1}`).setLabel('Next').setEmoji(E.nav_next).setStyle(ButtonStyle.Primary).setDisabled(p.page >= p.pages - 1));
  } else row.addComponents(buildHomeBtn());
  return row;
}

function categoryView(catKey, prefix, page, viewerId) {
  const embed = buildCategoryEmbed(catKey, prefix, page, viewerId);
  if (!embed) return null;
  const p = pageOf(catKey, page, viewerId);
  return { embeds: [embed], components: [buildSelectMenu(catKey, viewerId), ...buildCmdButtons(catKey, p.page, viewerId), buildNavRow(catKey, p.page, viewerId)] };
}

module.exports = {
  cooldown: 5_000,
  aliases: ['commands', 'h', 'cmds'],
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription(`View all bot commands`),

  async execute(interaction) {
    syncCatalog(interaction.client);
    const prefix = await fetchPrefix(interaction.guildId);
    const uid    = interaction.user.id;
    await interaction.reply({
      embeds: [buildHomeEmbed(prefix, uid)],
      components: [buildSelectMenu(null, uid), new ActionRowBuilder().addComponents(buildHomeBtn(true))],
      flags: MessageFlags.Ephemeral,
    });
  },

  async executePrefix(message, args, client) {
    syncCatalog(client ?? message.client);
    const prefix = await fetchPrefix(message.guildId);
    const uid    = message.author.id;
    await message.reply({
      embeds: [buildHomeEmbed(prefix, uid)],
      components: [buildSelectMenu(null, uid), new ActionRowBuilder().addComponents(buildHomeBtn(true))],
    });
  },

  async handleButton(interaction, args) {
    syncCatalog(interaction.client);
    const prefix = await fetchPrefix(interaction.guildId);
    const uid    = interaction.user.id;

    if (args[0] === 'home') {
      return interaction.update({
        embeds:     [buildHomeEmbed(prefix, uid)],
        components: [buildSelectMenu(null, uid), new ActionRowBuilder().addComponents(buildHomeBtn(true))],
      });
    }

    if (args[0] === 'cmd') {
      const [, catKey, cmdName, pageStr] = args;
      const cat = CATEGORIES[catKey];
      const cmd = cat && visible(cat, uid).find(c => c.name === cmdName);
      if (!cmd) return interaction.reply({ content: `${E.error} Command not found.`, flags: MessageFlags.Ephemeral });
      const backRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`help:back:${catKey}:${parseInt(pageStr, 10) || 0}`).setLabel(`← Back to ${cat.label}`).setStyle(ButtonStyle.Primary),
        buildHomeBtn(),
      );
      return interaction.update({ embeds: [buildCommandEmbed(cmd, prefix)], components: [backRow] });
    }

    if (args[0] === 'back' || args[0] === 'page') {
      const view = categoryView(args[1], prefix, parseInt(args[2], 10) || 0, uid);
      if (!view) return interaction.deferUpdate();
      return interaction.update(view);
    }
  },

  async handleSelect(interaction) {
    syncCatalog(interaction.client);
    const prefix = await fetchPrefix(interaction.guildId);
    const view   = categoryView(interaction.values[0], prefix, 0, interaction.user.id);
    if (!view) return interaction.deferUpdate();
    return interaction.update(view);
  },
};
