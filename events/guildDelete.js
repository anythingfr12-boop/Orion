'use strict';
const Guild  = require('../models/Guild');
const logger = require('../utils/logger');
module.exports = {
  name: 'guildDelete',
  async execute(client, guild) {
    if (guild.available === false) return;                // outage, not a removal
    logger.info(`[Guild] Left ${guild.name ?? guild.id} (${guild.id}) | total ${client.guilds.cache.size}`);
    // Keep data for 30 days in case the bot is re-added, then schedulers/expiry.js purges it
    await Guild.updateOne({ guildId: guild.id }, { $set: { leftAt: new Date() } }, { upsert: true }).catch(() => {});
  },
};
