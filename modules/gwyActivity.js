// ─────────────────────────────────────────────────────────────────────────────
//   modules/gwyActivity.js — message tracking for giveaway requirements and the
//   minimum 3-word message counter (/msg, /msglb …). Never blocks commands.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const UserActivity = require('../models/UserActivity');
const Giveaway     = require('../models/Giveaway');
const msgCounter   = require('../utils/msgCounter');
const { getConfig } = require('../utils/guildConfig');
const logger = require('../utils/logger');

function handle(message, isCommand) {
  (async () => {
    const conf = await getConfig(message.guild.id);
    const guildId = message.guild.id, userId = message.author.id, channelId = message.channelId;

    // ── Giveaway requirements: lifetime message count, @mentions, per-drop counters ──
    if (conf.modules.giveaways && (message.content || message.attachments?.size)) {
      if (UserActivity.shouldCount(channelId, userId)) {
        UserActivity.track(guildId, userId, channelId).catch(err => logger.error('Activity.track failed', err));

        const mentioned = [...(message.mentions?.users?.values() ?? [])].filter(u => !u.bot && u.id !== userId).map(u => u.id);
        if (mentioned.length) UserActivity.recordMentions(guildId, userId, mentioned).catch(err => logger.error('Activity.recordMentions failed', err));

        // A drop only counts messages sent in ITS channel after IT started
        Giveaway.updateMany(
          { guildId, channelId, dropGiveaway: true, ended: false, minMessages: { $gt: 0 } },
          { $inc: { [`dropMsgCounts.${userId}`]: 1 } },
        ).catch(err => logger.error('Drop msg count failed', err));
      }
    }

    // ── Minimum 3-word message counter (only acts in channels set with /msgchannel) ──
    if (conf.modules.msgcounter) await msgCounter.handleMessage(message, isCommand);
  })().catch(err => logger.error('[gwyActivity] failed', err));
}
module.exports = { handle };
