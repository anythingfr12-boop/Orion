// ─────────────────────────────────────────────
//   handlers/commandHandler.js
// ─────────────────────────────────────────────
'use strict';

const { Collection } = require('discord.js');
const { readdirSync } = require('fs');
const { join } = require('path');
const logger = require('../utils/logger');

module.exports = (client) => {
  client.commands      = new Collection(); // slash + prefix commands
  client.aliases       = new Collection(); // prefix aliases
  client.categories    = [];

  const commandsPath = join(__dirname, '..', 'commands');
  const categories   = readdirSync(commandsPath);

  for (const category of categories) {
    const categoryPath = join(commandsPath, category);
    const files        = readdirSync(categoryPath).filter(f => f.endsWith('.js'));

    client.categories.push(category);

    for (const file of files) {
      let command;
      try {
        command = require(join(categoryPath, file));
      } catch (err) {
        logger.warn(`Failed to load ${category}/${file}: ${err.message}`);
        continue;
      }

      // Validate structure
      if (!command?.data?.name || !command?.execute) {
        logger.warn(`Skipping malformed command: ${category}/${file}`);
        continue;
      }

      command.category = category;
      client.commands.set(command.data.name, command);

      // Register prefix aliases
      if (command.aliases?.length) {
        for (const alias of command.aliases) {
          client.aliases.set(alias, command.data.name);
        }
      }

      logger.success(`Loaded command: ${category}/${command.data.name}`);
    }
  }

  logger.info(`Total commands loaded: ${client.commands.size}`);
};
