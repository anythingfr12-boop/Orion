// events/ready.js
'use strict';

const { ActivityType } = require('discord.js');
const logger     = require('../utils/logger');
const cooldown   = require('../utils/cooldown');
const { startSchedulers } = require('../schedulers/reset');
const BotConfig  = require('../models/BotConfig');
const cfg        = require('../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  name: 'ready',
  once: true,

  async execute(client) {
    logger.ready(`Logged in as ${client.user.tag} | ${client.guilds.cache.size} guilds`);

    // ── Load dynamic config from DB ────────────────────────────────────────
    const bc = await BotConfig.findOne({ key: 'global' }).lean();

    // ── Activity rotation ──────────────────────────────────────────────────
    const botName = bc?.botName || cfg.BOT_NAME;
    const defaultStatuses = [
      { text: `/help  •  ${botName}`,                    type: ActivityType.Watching  },
      { text: `${client.guilds.cache.size} servers`,     type: ActivityType.Watching  },
      { text: `your messages ${E.fire}`,                 type: ActivityType.Watching  },
      { text: `type /help for commands`,                 type: ActivityType.Playing   },
    ];

    let i = 0;
    const tick = () => {
      if (bc?.activity?.text) {
        const typeMap = {
          WATCHING: ActivityType.Watching, PLAYING: ActivityType.Playing,
          LISTENING: ActivityType.Listening, COMPETING: ActivityType.Competing,
        };
        client.user.setActivity(bc.activity.text, { type: typeMap[bc.activity.type] ?? ActivityType.Watching });
      } else {
        const s = defaultStatuses[i % defaultStatuses.length];
        client.user.setActivity(s.text, { type: s.type });
        i++;
      }
    };
    tick();
    setInterval(tick, 30_000);

    // ── Sweep stale cooldowns every 10 min ─────────────────────────────────
    setInterval(() => cooldown.sweep(), 600_000);

    // ── Start auto reset schedulers ────────────────────────────────────────
    startSchedulers();

    await require('../utils/owners').loadAppOwners(client);
    await require('../utils/emojiGuard').init(client);
    {
      const o = require('../utils/owners').describeOwners();
      if (o.env.length + o.app.length) logger.info(`[Owners] OWNER_IDS: ${o.env.length} · application owner(s): ${o.app.length}`);
      else logger.warn('[Owners] No bot owner detected — set OWNER_IDS in .env, or /access and /deploy will refuse everyone.');
    }

    // ── Recover active giveaways after a restart ───────────────────────────
    await require('../schedulers/giveaway').rescheduleGiveaways(client);

    // ── Optional: auto-register slash commands when they changed (AUTO_DEPLOY=true) ──
    if (String(process.env.AUTO_DEPLOY).toLowerCase() === 'true') {
      try {
        const { collectFromClient, deploy, hashOf } = require('../utils/deploy');
        const DeployState = require('../models/DeployState');
        const cmds = collectFromClient(client), hash = hashOf(cmds);
        const prev = await DeployState.findOne({ key: 'commands' }).lean();
        if (prev?.value !== hash) {
          const guildId = process.env.GUILD_ID;
          await deploy(cmds, { scope: guildId ? 'guild' : 'global', guildId });
          await DeployState.updateOne({ key: 'commands' }, { value: hash }, { upsert: true });
          logger.info(`[Deploy] Slash commands changed — registered ${cmds.length} (${guildId ? 'guild' : 'global'})`);
        }
      } catch (err) { logger.error('[Deploy] auto-deploy failed', err); }
    }

    // ── Temp-ban / timed-mute expiry (DB-backed poller) ────────────────────
    require('../schedulers/expiry').startExpiryScheduler(client);

    logger.ready(`${botName} is fully online and ready!`);
  },
};
