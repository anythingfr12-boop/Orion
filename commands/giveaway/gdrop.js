// commands/giveaway/gdrop.js  —  Drop giveaway: same as a normal giveaway
// (people join, winners are drawn randomly at the end) just short-duration
// and flagged as a "drop" for display. Not first-click-instant-win.
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Giveaway = require('../../models/Giveaway');
const Guild    = require('../../models/Guild');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const { endGiveaway, joinRow } = require('../../utils/giveawayHelper');
const modLog   = require('../../utils/modLog');
const cfg      = require('../../config/config');
const ms       = require('ms');
const E        = cfg.EMOJIS;

// ── Create + run one drop instance, then resolve once it has ended ───────────
async function runOneDrop(channel, guild, params, dropNum, dropTotal) {
  const { prize, durMs, hostedBy, donorId, pingRoleId, requiredRoleId, winners, minMessages } = params;
  const endsAt = Math.floor((Date.now() + durMs) / 1000);

  const gwy = await Giveaway.create({
    guildId: guild.id, channelId: channel.id,
    hostedBy, prize, winners, endsAt,
    donor: donorId, requiredRoleId, pingRoleId,
    dropGiveaway: true,
    minMessages: minMessages ?? 0,
    // Drops never carry bonus-entry roles — every entrant gets exactly 1 entry.
    bonusRoles: [],
  });

  const embed = Embed.giveaway({
    prize, endsAt, winners, hostedBy, entries: 0, uniqueParticipants: 0,
    requiredRoleId, minMessages, dropGiveaway: true,
  });

  const content =
    (pingRoleId ? `<@&${pingRoleId}>  ` : '') +
    `${E.drop} **DROP!** Join now for a chance to win **${prize}**!` +
    (dropTotal > 1 ? `  _(drop ${dropNum}/${dropTotal})_` : '');

  const msg = await channel.send({ content, embeds: [embed], components: [joinRow(gwy._id, true)] });
  await Giveaway.updateOne({ _id: gwy._id }, { messageId: msg.id });

  // Wait until the (possibly /gwyedit-ed) end time, or until it's ended early.
  for (;;) {
    const live = await Giveaway.findById(gwy._id, 'ended endsAt').lean().catch(() => null);
    if (!live || live.ended) break;
    const remain = live.endsAt * 1000 - Date.now();
    if (remain <= 0) break;
    await new Promise(resolve => setTimeout(resolve, Math.min(remain, 5_000)));
  }
  await endGiveaway(gwy._id.toString(), guild).catch(() => {});
}

// ── Repeat drops sequentially with the same attributes ────────────────────────
async function runDropSeries(channel, guild, params, times) {
  for (let i = 1; i <= times; i++) {
    await runOneDrop(channel, guild, params, i, times);
    if (i < times) await new Promise(resolve => setTimeout(resolve, 2_000)); // brief gap between drops
  }
}

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  aliases:  ['drop', 'gd'],
  data: new SlashCommandBuilder()
    .setName('gdrop')
    .setDescription('Drop a short giveaway — winner(s) drawn randomly from everyone who joins in time!')
    .addStringOption(o => o.setName('prize').setDescription('What are you dropping?').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('How long to keep it open (max 10m). e.g. 30s, 2m, 5m').setRequired(true))
    .addIntegerOption(o => o.setName('winners').setDescription('How many winners for this drop (default 1)').setMinValue(1).setMaxValue(20))
    .addIntegerOption(o => o.setName('times').setDescription('How many times to repeat this drop with the same settings (default 1)').setMinValue(1).setMaxValue(20))
    .addIntegerOption(o => o.setName('min_messages').setDescription('Messages required in this channel AFTER the drop starts — only those who complete this can win').setMinValue(0))
    .addUserOption(o => o.setName('donor').setDescription('Who donated this prize?'))
    .addRoleOption(o => o.setName('ping_role').setDescription('Role to ping for this drop'))
    .addRoleOption(o => o.setName('required_role').setDescription('Only this role can join')),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    const prize        = interaction.options.getString('prize');
    const durStr       = interaction.options.getString('duration');
    const winners      = interaction.options.getInteger('winners') ?? 1;
    const times        = interaction.options.getInteger('times') ?? 1;
    const minMessages  = interaction.options.getInteger('min_messages') ?? 0;
    const donorUser    = interaction.options.getUser('donor');
    const pingRole     = interaction.options.getRole('ping_role');
    const requiredRole = interaction.options.getRole('required_role');
    const durMs        = ms(durStr);

    if (!durMs || durMs < 5_000 || durMs > 600_000)
      return interaction.reply({ embeds: [Embed.invalidArg('duration', '5 seconds – 10 minutes. e.g. `30s`, `5m`', durStr)], flags: MessageFlags.Ephemeral });

    await tempReply(interaction, {
      embeds: [Embed.success('Drop Started!',
        `${E.giveaway}  Drop is live in ${interaction.channel}!\n` +
        `${E.clock}  Duration per drop: **${durStr}**\n` +
        `${E.crown}  Winners per drop: **${winners}** (drawn randomly from everyone who joins)\n` +
        (times > 1 ? `${E.number}  Repeats: **${times}** drops\n` : '') +
        (minMessages > 0 ? `${E.messages}  Requirement: **${minMessages}+** messages in-channel since each drop starts — only those who complete it can win\n` : '')
      )],
      flags: MessageFlags.Ephemeral,
    });

    runDropSeries(interaction.channel, interaction.guild, {
      prize, durMs, hostedBy: interaction.user.id,
      donorId: donorUser?.id ?? null, pingRoleId: pingRole?.id ?? null,
      requiredRoleId: requiredRole?.id ?? null, winners, minMessages,
    }, times).catch(err => modLog.sendGwyLog(interaction.guild, Embed.log('Drop Error', E.error, [{ name: 'Error', value: `\`\`\`${err.message}\`\`\`` }])).catch(() => {}));

    await modLog.sendGwyLog(interaction.guild, Embed.log('Drop Started', E.giveaway, [
      { name: `${E.trophy}  Prize`,    value: prize,                         inline: true },
      { name: `${E.crown}  Winners`,   value: `**${winners}**`,              inline: true },
      { name: `${E.clock}  Duration`,  value: durStr,                        inline: true },
      { name: `${E.number}  Repeats`,  value: `**${times}**`,                inline: true },
      { name: `${E.channel}  Channel`, value: `<#${interaction.channelId}>`, inline: true },
      { name: `${E.mod}  Host`,        value: `<@${interaction.user.id}>`,   inline: true },
    ]));
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });
    if (args.length < 2) return message.reply({ embeds: [Embed.missingArgs('gdrop', '!gdrop <duration> <prize> [winners] [times]')] });

    const durStr  = args[0];
    // Optional trailing numeric args: !gdrop 30s <prize words...> [winners] [times]
    let rest = args.slice(1);
    let winners = 1, times = 1;
    if (rest.length > 1 && /^\d+$/.test(rest[rest.length - 1]) && /^\d+$/.test(rest[rest.length - 2])) {
      times   = Math.max(1, Math.min(20, parseInt(rest.pop(), 10)));
      winners = Math.max(1, Math.min(20, parseInt(rest.pop(), 10)));
    } else if (rest.length > 1 && /^\d+$/.test(rest[rest.length - 1])) {
      winners = Math.max(1, Math.min(20, parseInt(rest.pop(), 10)));
    }
    const prize = rest.join(' ');
    const durMs = ms(durStr);

    if (!durMs || durMs < 5_000 || durMs > 600_000)
      return message.reply({ embeds: [Embed.invalidArg('duration', '5s – 10m', durStr)] });
    if (!prize) return message.reply({ embeds: [Embed.missingArgs('gdrop', '!gdrop <duration> <prize> [winners] [times]')] });

    await tempReply(message, { embeds: [Embed.success('Drop Started!',
      `${E.giveaway}  Prize: **${prize}**  •  Duration: **${durStr}**  •  Winners: **${winners}**` +
      (times > 1 ? `  •  Repeats: **${times}**` : ''))] });

    runDropSeries(message.channel, message.guild, {
      prize, durMs, hostedBy: message.author.id,
      donorId: null, pingRoleId: null, requiredRoleId: null, winners, minMessages: 0,
    }, times).catch(err => modLog.sendGwyLog(message.guild, Embed.log('Drop Error', E.error, [{ name: 'Error', value: `\`\`\`${err.message}\`\`\`` }])).catch(() => {}));
  },
};
