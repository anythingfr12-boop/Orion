// ─────────────────────────────────────────────
//   utils/modLog.js — Send to configured log channel
// ─────────────────────────────────────────────
'use strict';

const GuildModel = require('../models/Guild');
const { getConfig } = require('./guildConfig');
const { LOG_OPT_IN } = require('../config/modules');
const logger = require('./logger');

async function _send(guild, channelId, embed) {
  try {
    if (!channelId) return;
    const channel = guild.channels.cache.get(channelId);
    if (!channel?.isTextBased()) return;
    const botMember = guild.members.me;
    if (!channel.permissionsFor(botMember)?.has(['SendMessages', 'EmbedLinks'])) return;
    await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.error('Failed to send log', err);
  }
}

/**
 * Send a log embed. `eventKey` (see config/modules.js LOG_EVENTS) selects the
 * per-event channel configured in the dashboard; falls back to the default
 * logging channel, then to the legacy mod-log channel.
 */
async function sendLog(guild, embed, eventKey = 'modAction') {
  try {
    const cfg = await getConfig(guild.id);
    if (cfg.modules.logging === false && eventKey !== 'modAction') return;
    const ev = cfg.logging.events?.[eventKey];
    if (ev ? ev.enabled === false : LOG_OPT_IN.includes(eventKey)) return;
    const channelId = ev?.channelId || cfg.logging.defaultChannelId || cfg.legacyLogChannelId;
    await _send(guild, channelId, embed);
  } catch (err) {
    logger.error('Failed to send mod log', err);
  }
}

/**
 * Send a giveaway log embed to the guild's configured giveaway-log channel.
 * Falls back to the mod-log channel if no giveaway-log channel is set.
 */
async function sendGwyLog(guild, embed) {
  try {
    const guildData = await GuildModel.findOne(
      { guildId: guild.id },
      'gwyLogChannelId logChannelId',
    ).lean();
    const channelId = guildData?.gwyLogChannelId || guildData?.logChannelId;
    await _send(guild, channelId, embed);
  } catch (err) {
    logger.error('Failed to send giveaway log', err);
  }
}

module.exports = { sendLog, sendGwyLog };
