// events/messageCreate.js  —  Prefix commands + XP + Message Counting
'use strict';

const GuildModel = require('../models/Guild');
const UserModel  = require('../models/User');
const cooldown   = require('../utils/cooldown');
const Embed      = require('../utils/embedBuilder');
const { randomXp, levelFromXp } = require('../utils/xpUtils');
const logger     = require('../utils/logger');
const cfg        = require('../config/config');
const ms         = require('ms');
const { gatePrefix } = require('../utils/commandGate');

const _seenMsg = new Set();

// ── Prefix cache (5 min TTL) ──────────────────────────────────────────────────
const prefixCache = new Map();
const PREFIX_TTL  = 300_000;

async function getPrefix(guildId) {
  const cached = prefixCache.get(guildId);
  if (cached && Date.now() < cached.expiry) return cached.value;
  const g      = await GuildModel.findOne({ guildId }, 'prefix').lean();
  const prefix = g?.prefix ?? process.env.DEFAULT_PREFIX ?? '!';
  prefixCache.set(guildId, { value: prefix, expiry: Date.now() + PREFIX_TTL });
  return prefix;
}

function invalidatePrefix(guildId) {
  prefixCache.delete(guildId);
}

// ── XP multiplier cache (5 min TTL) ──────────────────────────────────────────
const multCache = new Map();

async function getMultiplier(member, guildId) {
  let mults = multCache.get(guildId);
  if (!mults) {
    const g = await GuildModel.findOne({ guildId }, 'xpMultipliers').lean();
    mults   = g?.xpMultipliers ?? [];
    multCache.set(guildId, mults);
    setTimeout(() => multCache.delete(guildId), 300_000);
  }
  let best = 1;
  for (const m of mults) {
    if (member?.roles?.cache?.has(m.roleId) && m.multiplier > best) best = m.multiplier;
  }
  return best;
}

// ── XP channels cache (5 min TTL) ────────────────────────────────────────────
const xpChCache = new Map();

async function getXpChannels(guildId) {
  const cached = xpChCache.get(guildId);
  if (cached && Date.now() < cached.expiry) return cached.value;
  const g   = await GuildModel.findOne({ guildId }, 'xpChannelIds').lean();
  const ids = g?.xpChannelIds ?? [];
  xpChCache.set(guildId, { value: ids, expiry: Date.now() + PREFIX_TTL });
  return ids;
}

function invalidateXpChannels(guildId) {
  xpChCache.delete(guildId);
}

// ── Message count channels cache (5 min TTL) ──────────────────────────────────
const msgChCache = new Map();

async function getMsgCountChannels(guildId) {
  const cached = msgChCache.get(guildId);
  if (cached && Date.now() < cached.expiry) return cached.value;
  const g   = await GuildModel.findOne({ guildId }, 'msgCountChannelIds').lean();
  const ids = g?.msgCountChannelIds ?? [];
  msgChCache.set(guildId, { value: ids, expiry: Date.now() + PREFIX_TTL });
  return ids;
}

function invalidateMsgCountChannels(guildId) {
  msgChCache.delete(guildId);
}

// ── Guild level-up settings cache (5 min TTL) ─────────────────────────────────
const levelCache = new Map();

async function getLevelSettings(guildId) {
  const cached = levelCache.get(guildId);
  if (cached && Date.now() < cached.expiry) return cached.value;
  const g = await GuildModel.findOne({ guildId }, 'levelChannelId levelRoles').lean();
  const value = {
    levelChannelId: g?.levelChannelId ?? null,
    levelRoles:     g?.levelRoles ?? [],
  };
  levelCache.set(guildId, { value, expiry: Date.now() + PREFIX_TTL });
  return value;
}

// ── Assign level roles to a member ───────────────────────────────────────────
async function assignLevelRoles(member, newLevel, levelRoles) {
  try {
    const toAdd = levelRoles.filter(lr => lr.level === newLevel);
    for (const lr of toAdd) {
      const role = member.guild.roles.cache.get(lr.roleId);
      if (role && !member.roles.cache.has(lr.roleId)) {
        await member.roles.add(role, `Level ${newLevel} role reward`).catch(() => {});
      }
    }
  } catch (_) {}
}

module.exports = {
  name: 'messageCreate',
  invalidatePrefix,
  invalidateXpChannels,
  invalidateMsgCountChannels,

  async execute(client, message) {
    if (!message || message.author?.bot || !message.guild) return;
    if (_seenMsg.has(message.id)) return;                 // already handled by another listener / duplicate process
    _seenMsg.add(message.id); setTimeout(() => _seenMsg.delete(message.id), 8_000);

    const guildId = message.guild.id;
    const userId  = message.author.id;
    const E       = cfg.EMOJIS;

    // ── Automod (Dyno-style) ──────────────────────────────────────────────
    if (await require('../modules/automod').handle(message)) return;

    const prefix    = await getPrefix(guildId);
    const isCommand = typeof message.content === 'string' && message.content.startsWith(prefix);

    // ── Giveaway requirement tracking + minimum 3-word message counter (non-blocking) ──
    require('../modules/gwyActivity').handle(message, isCommand);
    if (!isCommand) require('../modules/autoresponder').handle(message);

    const isReplyToBot = !!(
      message.reference?.messageId &&
      (await message.channel.messages.fetch(message.reference.messageId).catch(() => null))?.author?.bot
    );

    // ── XP (non-blocking) ───────────────────────────────────────────────────
    const xpKey      = `xp:${guildId}`;
    const msgKey     = `msgcount:${guildId}`;

    if (!isCommand) {
      const xpChannels     = await getXpChannels(guildId);
      const msgChChannels  = await getMsgCountChannels(guildId);

      const xpAllowed  = xpChannels.length === 0 || xpChannels.includes(message.channelId);
      const msgAllowed = msgChChannels.length === 0 || msgChChannels.includes(message.channelId);

      // ── XP grant ─────────────────────────────────────────────────────
      if (xpAllowed && cooldown.check(xpKey, userId) <= 0) {
        cooldown.set(xpKey, userId, cfg.XP.MSG_COOLDOWN);

        setImmediate(async () => {
          try {
            const mult       = await getMultiplier(message.member, guildId);
            const botPenalty = isReplyToBot ? (cfg.XP.BOT_REPLY_MULT ?? 0.5) : 1;
            const earned     = Math.max(1, Math.floor(randomXp() * mult * botPenalty));

            // When XP channels are also msg count channels (or msg channels empty),
            // count messages here and skip the extra increment below.
            const xpAlsoCountsMsg = msgChChannels.length === 0 || msgChChannels.includes(message.channelId);

            const inc = {
              xp:       earned,
              weeklyXp: earned,
              dailyXp:  earned,
            };
            if (xpAlsoCountsMsg) {
              inc.messageCount       = 1;
              inc.weeklyMessageCount = 1;
              inc.dailyMessageCount  = 1;
            }

            const userData = await UserModel.findOneAndUpdate(
              { userId, guildId },
              { $inc: inc, $set: { lastXpAt: Date.now() } },
              { upsert: true, new: true, setDefaultsOnInsert: true },
            );

            const oldLevel = levelFromXp(userData.xp - earned).level;
            const newLevel = levelFromXp(userData.xp).level;

            if (newLevel > oldLevel) {
              const { levelChannelId, levelRoles } = await getLevelSettings(guildId);

              let levelChannel = message.channel;
              if (levelChannelId) {
                const configured = message.guild.channels.cache.get(levelChannelId);
                if (configured?.isTextBased()) levelChannel = configured;
              }

              await levelChannel.send({
                embeds: [
                  Embed.raw(cfg.COLORS.LEVEL)
                    .setTitle(`${E.levelup}  Level Up!`)
                    .setDescription(
                      `${E.sparkle}  <@${userId}> just reached **Level ${newLevel}**!\n` +
                      `${E.fire}  Keep chatting to climb higher!`,
                    )
                    .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
                    .setTimestamp(),
                ],
              }).catch(() => {});

              if (levelRoles.length && message.member) {
                await assignLevelRoles(message.member, newLevel, levelRoles);
              }
            }
          } catch (err) {
            logger.error('XP grant error', err);
          }
        });
      }

      // ── Message-count-only channels (not an XP channel) ──────────────
      // If the channel is in msgCountChannels but NOT in xpChannels,
      // increment message count only (no XP), with a separate 60s cooldown.
      const isXpChannel  = xpChannels.length === 0 || xpChannels.includes(message.channelId);
      const isMsgOnly    = msgAllowed && !isXpChannel;

      if (isMsgOnly && cooldown.check(msgKey, userId) <= 0) {
        cooldown.set(msgKey, userId, cfg.XP.MSG_COOLDOWN);
        setImmediate(async () => {
          try {
            await UserModel.findOneAndUpdate(
              { userId, guildId },
              {
                $inc: { messageCount: 1, weeklyMessageCount: 1, dailyMessageCount: 1 },
              },
              { upsert: true, setDefaultsOnInsert: true },
            );
          } catch (err) {
            logger.error('Msg count error', err);
          }
        });
      }
    }

    // ── Prefix command parsing ───────────────────────────────────────────────
    if (!isCommand) return;

    const args    = message.content.slice(prefix.length).trimStart().split(/ +/);
    const cmdName = args.shift()?.toLowerCase();
    if (!cmdName) return;

    const resolved = client.aliases.get(cmdName) ?? cmdName;
    const command  = client.commands.get(resolved);

    if (!command) {
      // ── Custom commands (dashboard → Custom Commands) ─────────────────────
      const conf = await require('../utils/guildConfig').getConfig(message.guild.id);
      const custom = conf.modules.customcmds && conf.customcmds.commands.find(c => c.name === cmdName);
      if (custom) {
        const { fill } = require('../utils/template');
        const f = t => fill(t, message.member).replace(/\{channel\}/gi, `<#${message.channelId}>`).replace(/\{args\}/gi, args.join(' '));
        return message.channel.send(require('../utils/messageBuilder').buildMessage(custom, f(custom.response), f, { mentionUserId: message.author.id })).catch(() => {});
      }
      return message.reply({
        embeds: [Embed.warn('Unknown Command',
          `${E.error}  No command named \`${cmdName}\` found.\n\n` +
          `${E.help}  Use \`${prefix}help\` to see all available commands.`,
        )],
      }).catch(() => {});
    }

    if (command.slashOnly || !command.executePrefix) {
      return message.reply({
        embeds: [Embed.info('Slash Command Only',
          `${E.info}  \`${cmdName}\` can only be used as a slash command.\n\n` +
          `${E.sparkle}  Try: \`/${command.data.name}\``,
        )],
      }).catch(() => {});
    }

    if (!(await gatePrefix(message, command, args))) return;

    const cd        = command.cooldown ?? cfg.COOLDOWNS.DEFAULT;
    const remaining = cooldown.check(command.data.name, userId);
    if (remaining > 0) {
      return message.reply({
        embeds: [Embed.warn('Slow Down!',
          `${E.clock}  Wait **${ms(remaining, { long: true })}** before using \`${prefix}${command.data.name}\` again.`,
        )],
      }).catch(() => {});
    }

    cooldown.set(command.data.name, userId, cd);

    try {
      logger.cmd(`${prefix}${command.data.name} — ${message.author.tag} [${guildId}]`);
      await command.executePrefix(message, args, client);
    } catch (err) {
      cooldown.clear(command.data.name, userId);
      logger.error(`Prefix error: ${command.data.name}`, err);
      await message.reply({
        embeds: [Embed.error('Command Error',
          `An error occurred running that command.\n\`\`\`${err.message}\`\`\`\n\n` +
          `${E.info}  Try \`${prefix}help ${command.data.name}\` for usage info.`,
        )],
      }).catch(() => {});
    }
  },
};
