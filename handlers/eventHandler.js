// ─────────────────────────────────────────────
//   handlers/eventHandler.js
// ─────────────────────────────────────────────
'use strict';

const { readdirSync } = require('fs');
const { join }        = require('path');
const logger          = require('../utils/logger');

module.exports = (client) => {
  const eventsPath = join(__dirname, '..', 'events');
  const files      = readdirSync(eventsPath).filter(f => f.endsWith('.js'));

  for (const file of files) {
    const event = require(join(eventsPath, file));

    if (!event?.name || !event?.execute) {
      logger.warn(`Skipping malformed event: ${file}`);
      continue;
    }

    if (event.once) {
      client.once(event.name, (...args) => event.execute(client, ...args));
    } else {
      client.on(event.name, (...args) => event.execute(client, ...args));
    }

    logger.success(`Loaded event: ${event.name}`);
  }
};
