'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const cfg    = require('../config/config');
const E      = cfg.EMOJIS;

// ── Edit Snipe Cache ──────────────────────────────────────────────────────────
// Stores the last edited message (before state) per channel.
function getEditSnipeCache(client) {
  if (!client.editSnipeCache) client.editSnipeCache = new Map();
  return client.editSnipeCache;
}

module.exports = {
  name: 'messageUpdate',
  async execute(client, oldMsg, newMsg) {
    if (!newMsg.guild || newMsg.author?.bot) return;
    if (oldMsg.content === newMsg.content) return;

    // ── Store in edit snipe cache ─────────────────────────────────────
    const cache = getEditSnipeCache(client);
    cache.set(newMsg.channelId, {
      before:      oldMsg.content || null,
      after:       newMsg.content || null,
      authorId:    newMsg.author?.id,
      authorTag:   newMsg.author?.tag ?? 'Unknown User',
      authorAvatar: newMsg.author?.displayAvatarURL({ size: 256 }) ?? null,
      channelId:   newMsg.channelId,
      messageUrl:  newMsg.url,
      editedAt:    Date.now(),
    });
    // Auto-expire after 10 minutes
    setTimeout(() => {
      const c = getEditSnipeCache(client);
      const entry = c.get(newMsg.channelId);
      if (entry?.editedAt === cache.get(newMsg.channelId)?.editedAt) c.delete(newMsg.channelId);
    }, 600_000);

    // ── Mod log ───────────────────────────────────────────────────────
    const embed = Embed.log('Message Edited', E.edit, [
      { name: `${E.mod} Author`,    value: `<@${newMsg.author?.id}>\n\`${newMsg.author?.tag}\``, inline: true },
      { name: `${E.log} Channel`,   value: `<#${newMsg.channelId}>`, inline: true },
      { name: '\u200b', value: '\u200b', inline: true },
      { name: `${E.warn} Before`,   value: (oldMsg.content?.slice(0, 512)) || '*Empty*', inline: false },
      { name: `${E.edit} After`,    value: (newMsg.content?.slice(0, 512)) || '*Empty*', inline: false },
      { name: `${E.info} Jump`,     value: `[Click here](${newMsg.url})`, inline: true },
    ]);
    await modLog.sendLog(newMsg.guild, embed, 'messageEdit');
  },
};
