// ─────────────────────────────────────────────
//   handlers/deploySlash.js        npm run deploy
//   Uses GUILD_ID (instant, one server) if set, otherwise global (up to ~1h).
// ─────────────────────────────────────────────
'use strict';
require('dotenv').config();
const { collectFromDisk, deploy } = require('../utils/deploy');

(async () => {
  const commands = collectFromDisk();
  const guildId  = process.env.GUILD_ID;
  console.log(`Deploying ${commands.length} slash commands (${guildId ? 'guild ' + guildId : 'global'})...`);
  await deploy(commands, { scope: guildId ? 'guild' : 'global', guildId });
  console.log(`✅ Successfully deployed ${commands.length} slash commands.`);
  if (!guildId) console.log('ℹ️  Global deploy can take up to 1 hour to propagate.');
})().catch(e => { console.error(e); process.exit(1); });
