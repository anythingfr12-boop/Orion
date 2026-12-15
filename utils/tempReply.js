// utils/tempReply.js — send a confirmation reply that auto-deletes itself.
//
// Used for "action confirmed" messages (giveaway started, prefix
// updated, etc.) — NOT for the giveaway/drop embeds themselves (those must
// stay so people can click Join), and not for errors (people need time to
// read what went wrong).
'use strict';

const DEFAULT_DELAY_MS = 4000; // within the requested 3-5s window

/**
 * @param {import('discord.js').ChatInputCommandInteraction | import('discord.js').Message} ctx
 * @param {object} payload  — the embeds/content/flags object you'd normally pass to reply()
 * @param {number} [delayMs]
 */
async function tempReply(ctx, payload, delayMs = DEFAULT_DELAY_MS) {
  const isInteraction = typeof ctx.isRepliable === 'function';

  if (isInteraction) {
    if (ctx.replied || ctx.deferred) {
      await ctx.editReply(payload);
    } else {
      await ctx.reply(payload);
    }
    setTimeout(() => ctx.deleteReply().catch(() => {}), delayMs);
  } else {
    const sent = await ctx.reply(payload);
    setTimeout(() => sent.delete().catch(() => {}), delayMs);
  }
}

module.exports = { tempReply };
