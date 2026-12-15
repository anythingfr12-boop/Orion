// ─────────────────────────────────────────────────────────────────────────────
//   npm run emojis:migrate
//   Copies every custom emoji used in config/config.js that THIS bot cannot use
//   (because it is not in the server that owns them) into the bot's own
//   "Application Emojis", which work in every server. Writes config/emoji-map.json
//   — your config.js is never edited; the map is applied automatically at startup.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');

const E = require('../config/config').EMOJIS;
const MAP_FILE = path.join(__dirname, '..', 'config', 'emoji-map.json');
const CUSTOM = /^<(a?):(\w{2,32}):(\d{17,20})>$/;
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  if (!process.env.TOKEN) throw new Error('TOKEN is missing in .env');
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  await client.login(process.env.TOKEN);
  await new Promise(r => client.once('clientReady', r).once('ready', r));
  await client.application.fetch();
  const appEmojis = await client.application.emojis.fetch();

  const map = fs.existsSync(MAP_FILE) ? JSON.parse(fs.readFileSync(MAP_FILE, 'utf8')) : {};
  const wanted = new Map();                                   // id -> { animated, name }
  for (const v of Object.values(E)) { const m = CUSTOM.exec(String(v).trim()); if (m) wanted.set(m[3], { animated: !!m[1], name: m[2] }); }
  console.log(`Config uses ${wanted.size} custom emojis.`);

  let ok = 0, skipped = 0, failed = 0;
  for (const [id, { animated, name }] of wanted) {
    if (map[id] || client.emojis.cache.has(id) || appEmojis.has(id)) { skipped++; continue; }   // already usable
    const url = `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}?size=128&quality=lossless`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`CDN returned ${res.status} (emoji deleted?)`);
      const buf = Buffer.from(await res.arrayBuffer());
      let base = name.replace(/\W/g, '_').slice(0, 28); if (base.length < 2) base = `emoji_${base}`;
      let finalName = base, n = 1;
      while (client.application.emojis.cache.some(e => e.name === finalName)) finalName = `${base}_${n++}`;
      const created = await client.application.emojis.create({ attachment: buf, name: finalName });
      map[id] = `<${created.animated ? 'a' : ''}:${created.name}:${created.id}>`;
      ok++; console.log(`  ✔ ${name} → ${map[id]}`);
      await sleep(600);                                        // stay well inside rate limits
    } catch (err) { failed++; console.warn(`  ✘ ${name} (${id}): ${err.message}`); }
  }
  fs.writeFileSync(MAP_FILE, JSON.stringify(map, null, 2));
  console.log(`\nDone — copied ${ok}, already usable ${skipped}, failed ${failed}.  Map saved to config/emoji-map.json`);
  if (failed) console.log('Failed ones (deleted/unavailable) are replaced with plain emojis automatically at startup.');
  await client.destroy(); process.exit(0);
})().catch(err => { console.error('Migration failed:', err.message); process.exit(1); });
