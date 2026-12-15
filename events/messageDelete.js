'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const cfg    = require('../config/config');
const E      = cfg.EMOJIS;

// ── Snipe Cache ───────────────────────────────────────────────────────────────
// Stores the last deleted message per channel for the !snipe command.
// Max 10 minutes retention.
function getSnipeCache(client) {
  if (!client.snipeCache) client.snipeCache = new Map();
  return client.snipeCache;
}

module.exports = {
  name: 'messageDelete',
  async execute(client, message) {
    if (!message.guild || message.author?.bot) return;

    // ── Store in snipe cache ───────────────────────────────────────────
    const cache = getSnipeCache(client);
    cache.set(message.channelId, {
      content:     message.content || null,
      authorId:    message.author?.id,
      authorTag:   message.author?.tag ?? 'Unknown User',
      authorAvatar: message.author?.displayAvatarURL({ size: 256 }) ?? null,
      channelId:   message.channelId,
      guildId:     message.guildId,
      attachments: [...(message.attachments?.values() ?? [])].slice(0, 3).map(a => ({ url: a.url, name: a.name })),
      deletedAt:   Date.now(),
    });
    // Auto-expire after 10 minutes
    setTimeout(() => {
      const c = getSnipeCache(client);
      const entry = c.get(message.channelId);
      if (entry?.deletedAt === cache.get(message.channelId)?.deletedAt) c.delete(message.channelId);
    }, 600_000);

    // ── Mod log ───────────────────────────────────────────────────────
    const embed = Embed.log('Message Deleted', E.delete, [
      { name: `${E.mod} Author`,   value: `<@${message.author?.id}>\n\`${message.author?.tag ?? 'Unknown'}\``, inline: true },
      { name: `${E.log} Channel`,  value: `<#${message.channelId}>`, inline: true },
      { name: `${E.edit} Content`, value: (message.content?.slice(0, 1024)) || '*No text content*', inline: false },
    ]);
    await modLog.sendLog(message.guild, embed, 'messageDelete');
  },
};
