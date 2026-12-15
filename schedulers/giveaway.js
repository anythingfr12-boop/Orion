// schedulers/giveaway.js  —  Recover & reschedule active giveaways after restart
'use strict';
const Giveaway    = require('../models/Giveaway');
const { endGiveaway, scheduleEnd } = require('../utils/giveawayHelper');
const logger      = require('../utils/logger');

async function rescheduleGiveaways(client) {
  try {
    const now    = Math.floor(Date.now() / 1000);
    const active = await Giveaway.find({ ended: false }).lean();

    let recovered = 0, expired = 0;

    for (const gwy of active) {
      const guild = client.guilds.cache.get(gwy.guildId);
      if (!guild) continue;

      const remainMs = (gwy.endsAt - now) * 1000;

      if (remainMs <= 0) {
        // Already expired while bot was offline — end immediately
        setImmediate(() => endGiveaway(gwy._id.toString(), guild).catch(err => logger.error('Recover end failed', err)));
        expired++;
      } else {
        // Still running — reschedule the timer
        scheduleEnd(gwy._id.toString(), guild, gwy.endsAt);
        recovered++;
      }
    }

    if (active.length) logger.info(`[Giveaway] Recovered ${recovered} active, ended ${expired} expired giveaways`);
  } catch (err) {
    logger.error('[Giveaway] Failed to reschedule giveaways', err);
  }
}

module.exports = { rescheduleGiveaways };
