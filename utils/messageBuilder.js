// ─────────────────────────────────────────────────────────────────────────────
//   utils/messageBuilder.js — turn "text + embed options" into a Discord message.
//   Used by welcome, custom commands and auto responders (colour, title, image…).
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const { EmbedBuilder } = require('discord.js');
const cfg = require('../config/config');

const toInt = h => (h ? parseInt(h.replace('#', ''), 16) : null);

/**
 * @param o     { embed, color, title, imageUrl, thumbnailUrl, footer }
 * @param text  already-filled message text
 * @param fill  fn(str) → str for placeholders in title/footer
 * @param opts  { mentionUserId, fallbackThumbnail }
 */
function buildMessage(o, text, fill = s => s, opts = {}) {
  const allowedMentions = { parse: [], users: opts.mentionUserId ? [opts.mentionUserId] : [] };
  if (!o.embed) {
    // plain message: an image URL is appended so Discord shows its preview
    const body = [text, o.imageUrl].filter(Boolean).join('\n').slice(0, 2000);
    return { content: body || '\u200b', allowedMentions };
  }
  const e = new EmbedBuilder().setColor(toInt(o.color) ?? cfg.COLORS.DEFAULT).setDescription(String(text).slice(0, 4000));
  if (o.title)   e.setTitle(fill(o.title).slice(0, 256));
  if (o.footer)  e.setFooter({ text: fill(o.footer).slice(0, 2048) });
  if (o.imageUrl) e.setImage(o.imageUrl);
  const thumb = o.thumbnailUrl || opts.fallbackThumbnail;
  if (thumb) e.setThumbnail(thumb);
  return { embeds: [e], allowedMentions };
}
module.exports = { buildMessage, toInt };
