// ─────────────────────────────────────────────────────────────────────────────
//   utils/deploy.js — register slash commands with Discord (script, /deploy, auto-deploy)
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const crypto = require('crypto');
const { REST, Routes } = require('discord.js');
const { readdirSync } = require('fs');
const { join } = require('path');

function collectFromDisk() {
  const out = [], root = join(__dirname, '..', 'commands');
  for (const category of readdirSync(root)) {
    for (const file of readdirSync(join(root, category)).filter(f => f.endsWith('.js'))) {
      try { const c = require(join(root, category, file)); if (c?.data) out.push(c.data.toJSON()); }
      catch (err) { console.warn(`Skipping ${category}/${file}: ${err.message}`); }
    }
  }
  return out;
}
const collectFromClient = client => [...client.commands.values()].filter(c => c.data).map(c => c.data.toJSON());
const hashOf = cmds => crypto.createHash('sha256').update(JSON.stringify(cmds)).digest('hex');

/** @param scope 'global' | 'guild'  (guild needs guildId; instant, perfect for testing) */
async function deploy(commands, { scope = 'global', guildId } = {}) {
  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  const route = scope === 'guild'
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, guildId)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, { body: commands });
  return commands.length;
}
module.exports = { collectFromDisk, collectFromClient, deploy, hashOf };
