// commands/giveaway/gstart.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Giveaway = require('../../models/Giveaway');
const Guild    = require('../../models/Guild');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const { scheduleEnd, joinRow } = require('../../utils/giveawayHelper');
const modLog   = require('../../utils/modLog');
const cfg      = require('../../config/config');
const ms       = require('ms');
const E        = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  aliases:  ['gcreate', 'gc'],

  data: new SlashCommandBuilder()
    .setName('gstart')
    .setDescription('Start a new giveaway')
    // ── Core options ──────────────────────────────────────────────────────────
    .addStringOption(o => o.setName('prize').setDescription('What is being given away?').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('How long? e.g. 1h, 30m, 2d').setRequired(true))
    .addIntegerOption(o => o.setName('winners').setDescription('Number of winners (default 1)').setMinValue(1).setMaxValue(20))
    // ── Prize info ────────────────────────────────────────────────────────────
    .addUserOption(o => o.setName('donor').setDescription('Who donated this prize? (shown in embed)'))
    .addStringOption(o => o.setName('description').setDescription('Extra description, requirements or info to show'))
    .addStringOption(o => o.setName('banner').setDescription('Banner image/GIF URL'))
    // ── Role restrictions ─────────────────────────────────────────────────────
    .addRoleOption(o => o.setName('required_role').setDescription('Only members with this role can enter'))
    .addRoleOption(o => o.setName('blacklist_role').setDescription('Members with this role CANNOT enter'))
    .addRoleOption(o => o.setName('ping_role').setDescription('Role to ping when the giveaway starts'))
    // ── Age requirements ──────────────────────────────────────────────────────
    .addIntegerOption(o => o.setName('min_account_age').setDescription('Minimum Discord account age in days to enter').setMinValue(0))
    .addIntegerOption(o => o.setName('min_server_age').setDescription('Minimum days the user must have been in this server').setMinValue(0))
    // ── Activity requirements ─────────────────────────────────────────────────
    .addIntegerOption(o => o.setName('min_messages').setDescription('Minimum messages user must have sent to enter').setMinValue(0))
    .addChannelOption(o => o.setName('min_msg_channel').setDescription('If set, messages are counted only in this channel. Otherwise server-wide.'))
    .addUserOption(o => o.setName('mention_required').setDescription('User must have @mentioned this person somewhere in the server (e.g. birthday wish)'))
    // ── Other ─────────────────────────────────────────────────────────────────
    .addBooleanOption(o => o.setName('bonus_roles').setDescription('Use bonus-entry roles for this giveaway? (default: server setting)'))
    .addBooleanOption(o => o.setName('autoreroll').setDescription('Auto-reroll if winner has left the server?')),

  async execute(interaction) {
    const can = await isGwyManagerOrAdmin(interaction.member, interaction.guildId);
    if (!can) return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: MessageFlags.Ephemeral });

    const prize          = interaction.options.getString('prize');
    const durStr         = interaction.options.getString('duration');
    const winners        = interaction.options.getInteger('winners') ?? 1;
    const donorUser      = interaction.options.getUser('donor');
    const description    = interaction.options.getString('description');
    const bannerUrl      = interaction.options.getString('banner') ?? cfg.DEFAULT_GIVEAWAY_GIF;
    const requiredRole   = interaction.options.getRole('required_role');
    const blacklistRole  = interaction.options.getRole('blacklist_role');
    const pingRole       = interaction.options.getRole('ping_role');
    const minAccountAge  = interaction.options.getInteger('min_account_age') ?? 0;
    const minServerAge   = interaction.options.getInteger('min_server_age')  ?? 0;
    const minMessages    = interaction.options.getInteger('min_messages')    ?? 0;
    const minMsgChannel  = interaction.options.getChannel('min_msg_channel');
    const mentionTarget  = interaction.options.getUser('mention_required');
    const autoReroll     = interaction.options.getBoolean('autoreroll') ?? false;
    const useBonus       = interaction.options.getBoolean('bonus_roles');
    const durMs          = ms(durStr);

    if (!durMs || durMs < 10_000)
      return interaction.reply({ embeds: [Embed.invalidArg('duration', 'At least 10 seconds (e.g. `10m`, `1h`, `2d`)', durStr)], flags: MessageFlags.Ephemeral });

    const endsAt     = Math.floor((Date.now() + durMs) / 1000);
    const guildDoc   = await Guild.findOne({ guildId: interaction.guildId }, 'gwyRoles gwyBonusEnabled').lean();
    // per-giveaway choice wins; otherwise the server-wide on/off switch
    const bonusOn    = useBonus ?? (guildDoc?.gwyBonusEnabled !== false);
    const bonusRoles = bonusOn ? (guildDoc?.gwyRoles ?? []) : [];

    const gwy = await Giveaway.create({
      guildId:          interaction.guildId,
      channelId:        interaction.channelId,
      hostedBy:         interaction.user.id,
      prize, winners, endsAt, description, bannerUrl, autoReroll, bonusRoles,
      donor:            donorUser?.id   ?? null,
      requiredRoleId:   requiredRole?.id  ?? null,
      blacklistRoleId:  blacklistRole?.id ?? null,
      pingRoleId:       pingRole?.id      ?? null,
      minAccountAge, minServerAge, minMessages,
      minMsgChannelId:  minMsgChannel?.id ?? null,
      mentionRequired:  mentionTarget?.id ?? null,
    });

    const embed = Embed.giveaway({
      prize, endsAt, winners, hostedBy: interaction.user.id, entries: 0, uniqueParticipants: 0,
      description, bannerUrl, bonusRoles,
      donor:            donorUser?.id,
      requiredRoleId:   requiredRole?.id,
      blacklistRoleId:  blacklistRole?.id,
      minAccountAge, minServerAge, minMessages,
      minMsgChannelId:  minMsgChannel?.id ?? null,
      mentionRequired:  mentionTarget?.id ?? null,
    });

    const content = pingRole ? `${pingRole}  ${E.giveaway} A new giveaway has started!` : undefined;
    const msg = await interaction.channel.send({ content, embeds: [embed], components: [joinRow(gwy._id)] });
    await Giveaway.updateOne({ _id: gwy._id }, { messageId: msg.id });

    // Build summary for confirmation
    const reqs = [];
    if (minAccountAge > 0) reqs.push(`Account: **${minAccountAge}d** old`);
    if (minServerAge  > 0) reqs.push(`Server: **${minServerAge}d** member`);
    if (minMessages   > 0) reqs.push(`**${minMessages}** messages${minMsgChannel ? ` in ${minMsgChannel}` : ''}`);
    if (mentionTarget)     reqs.push(`Must have mentioned <@${mentionTarget.id}>`);
    if (requiredRole)      reqs.push(`Has role <@&${requiredRole.id}>`);

    await tempReply(interaction, {
      embeds: [Embed.success('Giveaway Started!',
        `${E.giveaway}  Live in ${interaction.channel}!\n` +
        `${E.trophy}  Prize: **${prize}**\n` +
        `${E.clock}  Ends: <t:${endsAt}:R>\n` +
        `${E.crown}  Winners: **${winners}**` +
        (donorUser  ? `\n${E.gift}  Donor: <@${donorUser.id}>` : '') +
        (pingRole   ? `\n${E.role}  Pinged: <@&${pingRole.id}>` : '') +
        (bonusRoles.length ? `\n${E.star}  Bonus entry roles: **${bonusRoles.length}**` : '') +
        (reqs.length ? `\n\n${E.requirements}  **Requirements:**\n• ${reqs.join('\n• ')}` : ''))],
      flags: MessageFlags.Ephemeral,
    });

    scheduleEnd(gwy._id.toString(), interaction.guild, endsAt);

    await modLog.sendGwyLog(interaction.guild, Embed.log('Giveaway Started', E.giveaway, [
      { name: `${E.trophy}  Prize`,    value: prize,                           inline: true  },
      { name: `${E.crown}  Winners`,   value: `**${winners}**`, inline: true  },
      { name: `${E.clock}  Duration`,  value: durStr,                          inline: true  },
      { name: `${E.channel}  Channel`, value: `<#${interaction.channelId}>`,   inline: true  },
      { name: `${E.mod}  Host`,        value: `<@${interaction.user.id}>`,      inline: true  },
      ...(donorUser ? [{ name: `${E.gift}  Donor`, value: `<@${donorUser.id}>`, inline: true }] : []),
      ...(reqs.length ? [{ name: `${E.requirements}  Requirements`, value: reqs.join('\n'), inline: false }] : []),
    ]));
  },

  async executePrefix(message, args) {
    const can = await isGwyManagerOrAdmin(message.member, message.guildId);
    if (!can) return message.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')] });

    // Usage: !gstart <duration> <winners> <prize...>
    if (args.length < 3)
      return message.reply({ embeds: [Embed.missingArgs('gstart', '!gstart <duration> <winners> <prize>')] });

    const durStr  = args[0];
    const winners = parseInt(args[1], 10);
    const prize   = args.slice(2).join(' ');
    const durMs   = ms(durStr);

    if (!durMs || durMs < 10_000)  return message.reply({ embeds: [Embed.invalidArg('duration', 'e.g. 10m, 1h, 2d', durStr)] });
    if (isNaN(winners) || winners < 1) return message.reply({ embeds: [Embed.invalidArg('winners', 'a number ≥ 1', args[1])] });

    const endsAt     = Math.floor((Date.now() + durMs) / 1000);
    const guildDoc   = await Guild.findOne({ guildId: message.guildId }, 'gwyRoles gwyBonusEnabled').lean();
    const bonusRoles = guildDoc?.gwyBonusEnabled === false ? [] : (guildDoc?.gwyRoles ?? []);
    const bannerUrl  = cfg.DEFAULT_GIVEAWAY_GIF;

    const gwy = await Giveaway.create({
      guildId: message.guildId, channelId: message.channelId,
      hostedBy: message.author.id, prize, winners, endsAt,
      bannerUrl, autoReroll: false, bonusRoles,
    });

    const embed = Embed.giveaway({ prize, endsAt, winners, hostedBy: message.author.id, entries: 0, uniqueParticipants: 0, bannerUrl, bonusRoles });
    const msg   = await message.channel.send({ embeds: [embed], components: [joinRow(gwy._id)] });
    await Giveaway.updateOne({ _id: gwy._id }, { messageId: msg.id });
    await tempReply(message, { embeds: [Embed.success('Giveaway Started!', `${E.giveaway}  Prize: **${prize}**  •  Ends <t:${endsAt}:R>  •  **${winners}** winner(s)\n${E.info}  Use \`/gstart\` for advanced options (age limits, message requirements, donor, etc.)`)] });
    scheduleEnd(gwy._id.toString(), message.guild, endsAt);
  },
};
