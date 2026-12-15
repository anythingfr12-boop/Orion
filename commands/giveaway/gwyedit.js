// commands/giveaway/gwyedit.js  —  Edit a LIVE giveaway (everything), instantly
// reflected in the embed.
// Slash only. Every option is optional; run with no message_id to edit the newest
// active giveaway in the current channel.
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const Giveaway = require('../../models/Giveaway');
const { isGwyManagerOrAdmin } = require('../../utils/permissions');
const Guild    = require('../../models/Guild');
const { refreshGiveawayMessage, scheduleEnd, syncEntries } = require('../../utils/giveawayHelper');
const modLog   = require('../../utils/modLog');
const cfg      = require('../../config/config');
const ms       = require('ms');
const E        = cfg.EMOJIS;

const EPHEMERAL = MessageFlags.Ephemeral;

const CLEARABLE = [
  ['Description',            'description'],
  ['Banner image',           'banner'],
  ['Donor',                  'donor'],
  ['Required role',          'required_role'],
  ['Excluded (blacklist) role', 'blacklist_role'],
  ['Account-age requirement','min_account_age'],
  ['Server-age requirement', 'min_server_age'],
  ['Message requirement',    'min_messages'],
  ['Message channel',        'min_msg_channel'],
  ['Mention requirement',    'mention_required'],
  ['ALL requirements',       'all_requirements'],
];

const msgIdOpt = o => o.setName('message_id')
  .setDescription('Giveaway message ID (default: newest active giveaway in this channel)');

// Find the target giveaway (active only)
async function findGiveaway(interaction) {
  const msgId = interaction.options.getString('message_id');
  if (msgId) return Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId.trim(), ended: false });
  return (await Giveaway.findOne({ guildId: interaction.guildId, channelId: interaction.channelId, ended: false }).sort({ createdAt: -1 }))
      ?? (await Giveaway.findOne({ guildId: interaction.guildId, ended: false }).sort({ createdAt: -1 }));
}

// "2h" = 2h from now · "+30m" = extend by 30m · "-10m" = shorten by 10m
function parseDuration(str, currentEndsAt) {
  const m = /^([+-])?\s*(.+)$/.exec(str.trim());
  const dur = m && ms(m[2].trim());
  if (!dur || dur <= 0) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (m[1] === '+') return currentEndsAt + Math.floor(dur / 1000);
  if (m[1] === '-') return currentEndsAt - Math.floor(dur / 1000);
  return nowSec + Math.floor(dur / 1000);
}

module.exports = {
  cooldown: cfg.COOLDOWNS.GIVEAWAY,
  slashOnly: true,
  aliases: ['gedit'],

  data: new SlashCommandBuilder()
    .setName('gwyedit')
    .setDescription('Edit a live giveaway — the embed updates instantly')
    .addStringOption(msgIdOpt)
    .addStringOption(o => o.setName('prize').setDescription('New prize'))
    .addStringOption(o => o.setName('duration').setDescription('Time left from NOW (2h) — or +30m / -10m to extend / shorten'))
    .addIntegerOption(o => o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(20))
    .addStringOption(o => o.setName('description').setDescription('Description / requirements text'))
    .addStringOption(o => o.setName('banner').setDescription('Banner image/GIF URL'))
    .addUserOption(o => o.setName('donor').setDescription('Donor'))
    .addRoleOption(o => o.setName('required_role').setDescription('Only members with this role can enter'))
    .addRoleOption(o => o.setName('blacklist_role').setDescription('Members with this role cannot enter'))
    .addIntegerOption(o => o.setName('min_account_age').setDescription('Minimum account age (days)').setMinValue(0))
    .addIntegerOption(o => o.setName('min_server_age').setDescription('Minimum days in server').setMinValue(0))
    .addIntegerOption(o => o.setName('min_messages').setDescription('Minimum messages to enter').setMinValue(0))
    .addChannelOption(o => o.setName('min_msg_channel').setDescription('Count messages only in this channel'))
    .addUserOption(o => o.setName('mention_required').setDescription('Entrant must have mentioned this user'))
    .addBooleanOption(o => o.setName('bonus_roles').setDescription('true = use the server bonus-entry roles, false = everyone gets 1 entry'))
    .addBooleanOption(o => o.setName('autoreroll').setDescription('Auto-reroll if a winner left the server'))
    .addStringOption(o => o.setName('clear').setDescription('Remove a setting entirely')
      .addChoices(...CLEARABLE.map(([name, value]) => ({ name, value })))),

  async execute(interaction) {
    if (!await isGwyManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Giveaway Manager / Admin')], flags: EPHEMERAL });

    await interaction.deferReply({ flags: EPHEMERAL });
    const gwy = await findGiveaway(interaction);
    if (!gwy) return interaction.editReply({ embeds: [Embed.error('Not Found',
      'No active giveaway found. Pass `message_id`, or run this in the giveaway\'s channel.')] });

    const changes = [];
    let shownPrize = gwy.prize;
    const o = interaction.options;

    {
      const set = {};
      let newEndsAt = null;

      // 1) clear first, so a value passed in the same command wins
      const clear = o.getString('clear');
      const clearMap = {
        description:      () => { set.description = null;       changes.push('Description cleared'); },
        banner:           () => { set.bannerUrl = null;         changes.push('Banner removed'); },
        donor:            () => { set.donor = null;             changes.push('Donor cleared'); },
        required_role:    () => { set.requiredRoleId = null;    changes.push('Required role cleared'); },
        blacklist_role:   () => { set.blacklistRoleId = null;   changes.push('Excluded role cleared'); },
        min_account_age:  () => { set.minAccountAge = 0;        changes.push('Account-age requirement cleared'); },
        min_server_age:   () => { set.minServerAge = 0;         changes.push('Server-age requirement cleared'); },
        min_messages:     () => { set.minMessages = 0; set.minMsgChannelId = null; changes.push('Message requirement cleared'); },
        min_msg_channel:  () => { set.minMsgChannelId = null;   changes.push('Message channel cleared (server-wide)'); },
        mention_required: () => { set.mentionRequired = null;   changes.push('Mention requirement cleared'); },
      };
      if (clear === 'all_requirements') {
        for (const k of ['required_role', 'blacklist_role', 'min_account_age', 'min_server_age', 'min_messages', 'mention_required']) clearMap[k]();
      } else if (clear) clearMap[clear]();

      // 2) values
      const prize = o.getString('prize');
      if (prize) { set.prize = prize.slice(0, 250); shownPrize = set.prize; changes.push(`Prize → **${set.prize}**`); }

      const winners = o.getInteger('winners');
      if (winners != null) { set.winners = winners; changes.push(`Winners → **${winners}**`); }

      const description = o.getString('description');
      if (description) { set.description = description.slice(0, 1000); changes.push('Description updated'); }

      const banner = o.getString('banner');
      if (banner) {
        if (!Embed.safeUrl(banner.trim()))
          return interaction.editReply({ embeds: [Embed.invalidArg('banner', 'a direct image/GIF URL (png/jpg/gif/webp, or a tenor/giphy/imgur/discord link)', banner)] });
        set.bannerUrl = banner.trim(); changes.push('Banner updated');
      }

      const donor = o.getUser('donor');
      if (donor) { set.donor = donor.id; changes.push(`Donor → <@${donor.id}>`); }

      const reqRole = o.getRole('required_role');
      if (reqRole) { set.requiredRoleId = reqRole.id; changes.push(`Required role → <@&${reqRole.id}>`); }

      const blRole = o.getRole('blacklist_role');
      if (blRole) { set.blacklistRoleId = blRole.id; changes.push(`Excluded role → <@&${blRole.id}>`); }

      const accAge = o.getInteger('min_account_age');
      if (accAge != null) { set.minAccountAge = accAge; changes.push(`Account age → **${accAge}d**`); }

      const srvAge = o.getInteger('min_server_age');
      if (srvAge != null) { set.minServerAge = srvAge; changes.push(`Server age → **${srvAge}d**`); }

      const minMsgs = o.getInteger('min_messages');
      if (minMsgs != null) { set.minMessages = minMsgs; changes.push(`Min messages → **${minMsgs}**`); }

      const msgCh = o.getChannel('min_msg_channel');
      if (msgCh) { set.minMsgChannelId = msgCh.id; changes.push(`Message channel → <#${msgCh.id}>`); }

      const mention = o.getUser('mention_required');
      if (mention) { set.mentionRequired = mention.id; changes.push(`Must have mentioned <@${mention.id}>`); }

      const autoReroll = o.getBoolean('autoreroll');
      if (autoReroll != null) { set.autoReroll = autoReroll; changes.push(`Auto-reroll → **${autoReroll ? 'on' : 'off'}**`); }

      const useBonus = o.getBoolean('bonus_roles');
      if (useBonus != null) {
        if (gwy.dropGiveaway) return interaction.editReply({ embeds: [Embed.error('Not Allowed', 'Drops never use bonus entries — every entrant gets exactly 1.')] });
        const gd = await Guild.findOne({ guildId: interaction.guildId }, 'gwyRoles').lean();
        if (useBonus && !(gd?.gwyRoles?.length))
          return interaction.editReply({ embeds: [Embed.warn('No Bonus Roles', 'None configured yet — add some with `/setgwyroles add` first.')] });
        set.bonusRoles = useBonus ? gd.gwyRoles : [];
        changes.push(`Bonus entry roles → **${useBonus ? `on (${gd.gwyRoles.length})` : 'off'}**`);
      }

      const durStr = o.getString('duration');
      if (durStr) {
        newEndsAt = parseDuration(durStr, gwy.endsAt);
        if (!newEndsAt) return interaction.editReply({ embeds: [Embed.invalidArg('duration', 'e.g. `2h` (from now), `+30m` (extend), `-10m` (shorten)', durStr)] });
        if (newEndsAt * 1000 - Date.now() < 10_000)
          return interaction.editReply({ embeds: [Embed.error('Too Short', 'The giveaway must have at least **10 seconds** left. Use `/gend` to end it now.')] });
        set.endsAt = newEndsAt;
        changes.push(`Ends → <t:${newEndsAt}:R> (<t:${newEndsAt}:F>)`);
      }

      if (!changes.length)
        return interaction.editReply({ embeds: [Embed.warn('Nothing to Change', 'Pass at least one option to edit.')] });

      await Giveaway.updateOne({ _id: gwy._id }, { $set: set });
      if (newEndsAt) scheduleEnd(gwy._id.toString(), interaction.guild, newEndsAt);
      if (set.bonusRoles) await syncEntries(interaction.guild, gwy._id);
    }

    // ── instant embed refresh ───────────────────────────────────────────────
    const refreshed = await refreshGiveawayMessage(interaction.guild, gwy._id);

    await interaction.editReply({ embeds: [Embed.success('Giveaway Updated',
      `${E.giveaway}  **${shownPrize}** — <#${gwy.channelId}>\n\n` +
      changes.map(c => `• ${c}`).join('\n') +
      (refreshed ? '' : `\n\n${E.warn}  Saved, but I couldn't edit the giveaway message (deleted, or I lack access?).`))] });

    await modLog.sendGwyLog(interaction.guild, Embed.log('Giveaway Edited', E.pencil, [
      { name: `${E.trophy}  Giveaway`,  value: `${shownPrize}\n<#${gwy.channelId}>`, inline: true },
      { name: `${E.mod}  Edited by`,     value: `<@${interaction.user.id}>`,          inline: true },
      { name: `${E.note}  Changes`,      value: changes.join('\n').slice(0, 1000),   inline: false },
    ])).catch(() => {});
  },
};
