// ─────────────────────────────────────────────────────────────────────────────
//   index.js — PremiumBot Entry Point
//   Node.js ≥ 18 required | discord.js v14
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

require('dotenv').config();
require('./utils/emojiGuard').patch();          // a bad emoji can never crash a command

const {
  Client,
  GatewayIntentBits,
  Partials,
  Options,
  Collection,
} = require('discord.js');

const mongoose       = require('mongoose');
const logger         = require('./utils/logger');
const loadCommands   = require('./handlers/commandHandler');
const loadEvents     = require('./handlers/eventHandler');

// ── Validate env ─────────────────────────────────────────────────────────────
if (!process.env.TOKEN)     { logger.error('Missing TOKEN in .env'); process.exit(1); }
if (!process.env.MONGO_URI) { logger.error('Missing MONGO_URI in .env'); process.exit(1); }
if (!process.env.CLIENT_ID) { logger.error('Missing CLIENT_ID in .env'); process.exit(1); }

// ── Client ───────────────────────────────────────────────────────────────────
const cfg = require('./config/config');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildModeration,
    ...(cfg.USE_PRESENCE ? [GatewayIntentBits.GuildPresences] : []),
    GatewayIntentBits.MessageContent,
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.GuildMember,
    Partials.User,
    Partials.Reaction,
  ],

  // ── Cache optimization — CRITICAL for performance ─────────────────────────
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager:       { maxSize: 200 },   // Keep last 200 msgs per channel
    ReactionManager:      { maxSize: 0 },     // We don't use reactions in cache
    GuildMemberManager:   { maxSize: 500, keepOverLimit: m => m.id === m.client.user?.id },
    UserManager:          { maxSize: 500 },
  }),

  // ── Sweep stale data from cache ───────────────────────────────────────────
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: { interval: 3_600, lifetime: 1_800 }, // sweep msgs every hour
    guildMembers: { interval: 3_600, filter: () => member => !member.voice.channelId && member.id !== member.client.user.id },
  },
});

// ── Shared state ──────────────────────────────────────────────────────────────
client.commands      = new Collection();
client.aliases       = new Collection();
client.pendingConfirms = new Map();

// ── Load modules ─────────────────────────────────────────────────────────────
loadCommands(client);
loadEvents(client);

// ── MongoDB ───────────────────────────────────────────────────────────────────
(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      dbName:                   'premiumbot',   // always use the same database
      serverSelectionTimeoutMS: 10_000,
      socketTimeoutMS:          45_000,
    });
    logger.db('Connected to MongoDB');
  } catch (err) {
    logger.error('MongoDB connection failed', err);
    process.exit(1);
  }

  // ── Login ──────────────────────────────────────────────────────────────────
  try {
    await client.login(process.env.TOKEN);
    require('./dashboard/server').startDashboard(client);
  } catch (err) {
    logger.error('Discord login failed', err);
    process.exit(1);
  }
})();

// ── Global error handling ─────────────────────────────────────────────────────
process.on('unhandledRejection', (err) => logger.error('Unhandled rejection', err));
process.on('uncaughtException',  (err) => { logger.error('Uncaught exception', err); process.exit(1); });

client.on('error',       err  => logger.error('Client error', err));
client.on('warn',        msg  => logger.warn(msg));
client.on('shardError',  err  => logger.error('Shard error', err));

module.exports = client;
