// ─────────────────────────────────────────────────────────────────────────────
//   utils/ticketPanel.js — ticket types + panel rendering (shared by the
//   /ticketpanel command, the ticket handler and the web dashboard)
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
} = require('discord.js');
const { TicketPanel } = require('../models/Ticket');
const Embed = require('./embedBuilder');
const cfg   = require('../config/config');
const E     = cfg.EMOJIS;

const STYLE = { Primary: ButtonStyle.Primary, Secondary: ButtonStyle.Secondary, Success: ButtonStyle.Success, Danger: ButtonStyle.Danger };
const MAX_TYPES = 25;

/** The five original hard-coded types, used until a server configures its own. */
function legacyTypes(panel) {
  const m = panel?.messages ?? {};
  return [
    { key: 'support', label: 'Support', emoji: E.support,  style: 'Primary',   description: 'General help & questions', welcomeMessage: m.support },
    { key: 'donate',  label: 'Donate',  emoji: E.donate,   style: 'Success',   description: 'Donation inquiries',       welcomeMessage: m.donate  },
    { key: 'partner', label: 'Partner', emoji: E.partner,  style: 'Secondary', description: 'Partnership requests',     welcomeMessage: m.partner },
    { key: 'report',  label: 'Report',  emoji: E.warn_mod, style: 'Danger',    description: 'Report a member',          welcomeMessage: m.report  },
    { key: 'other',   label: 'Other',   emoji: E.ticket,   style: 'Secondary', description: 'Anything else',            welcomeMessage: m.other   },
  ];
}

function getTypes(panel) {
  return panel?.types?.length ? panel.types : legacyTypes(panel);
}

function findType(panel, key) {
  return getTypes(panel).find(t => t.key === key) ?? null;
}

function slugKey(str) {
  return String(str).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
}

/** True if Discord's builders accept this emoji (unicode or <:name:id>). */
const CUSTOM_EMOJI  = /^<a?:\w{2,32}:\d{17,20}>$/;
const UNICODE_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)/u;

function validEmoji(emoji) {
  if (!emoji || !(CUSTOM_EMOJI.test(emoji) || UNICODE_EMOJI.test(emoji))) return false;
  try { new ButtonBuilder().setEmoji(emoji); return true; } catch { return false; }
}

function safeEmoji(builder, emoji) {
  if (validEmoji(emoji)) builder.setEmoji(emoji);
  return builder;
}

/** Message components for the panel (buttons or a dropdown). */
function buildPanelComponents(panel) {
  const types = getTypes(panel).slice(0, MAX_TYPES);

  if (panel?.mode === 'select') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('ticket_select')
      .setPlaceholder('Select a ticket type…')
      .addOptions(types.map(t => {
        const opt = { label: t.label.slice(0, 100), value: t.key };
        if (t.description) opt.description = t.description.slice(0, 100);
        if (validEmoji(t.emoji)) opt.emoji = t.emoji;
        return opt;
      }));
    return [new ActionRowBuilder().addComponents(menu)];
  }

  const rows = [];
  for (let i = 0; i < types.length; i += 5) {
    const row = new ActionRowBuilder();
    for (const t of types.slice(i, i + 5)) {
      const btn = new ButtonBuilder()
        .setCustomId(`ticket_open:${t.key}`)
        .setLabel(t.label.slice(0, 80))
        .setStyle(STYLE[t.style] ?? ButtonStyle.Primary);
      row.addComponents(safeEmoji(btn, t.emoji));
    }
    rows.push(row);
  }
  return rows;
}

/** Post (or replace) the panel message. Returns the sent message. */
async function postPanel(guild, panel, channel) {
  const target = channel ?? guild.channels.cache.get(panel.panelChannelId);
  if (!target?.isTextBased()) throw new Error('Panel channel not found or not text-based.');

  if (panel.panelMessageId) {
    const oldCh  = guild.channels.cache.get(panel.panelChannelId);
    const old    = oldCh?.isTextBased() ? await oldCh.messages.fetch(panel.panelMessageId).catch(() => null) : null;
    if (old) await old.delete().catch(() => {});
  }

  const msg = await target.send({
    embeds: [Embed.ticketPanel(panel, getTypes(panel))],
    components: buildPanelComponents(panel),
  });
  await TicketPanel.updateOne({ guildId: guild.id }, { panelChannelId: target.id, panelMessageId: msg.id });
  return msg;
}

module.exports = { validEmoji, getTypes, findType, legacyTypes, slugKey, buildPanelComponents, postPanel, MAX_TYPES };
