// ─────────────────────────────────────────────────────────────────────────────
//   /access — BOT OWNER ONLY. Issue / list / revoke exclusive dashboard credentials.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const AccessKey = require('../../models/AccessKey');
const keys   = require('../../utils/accessKeys');
const { isOwner, notOwnerMessage } = require('../../utils/owners');
const E = require('../../config/config').EMOJIS;

const PAGE = 8;
const EPHEMERAL = MessageFlags.Ephemeral;
const fmt = d => (d ? `<t:${Math.floor(new Date(d).getTime() / 1000)}:R>` : '—');

function statusOf(k) {
  if (k.revoked) return `${E.dash_revoked} revoked`;
  if (k.expiresAt <= new Date()) return `${E.dash_expired} expired`;
  return `${E.dash_active} active`;
}

async function buildList(page = 0) {
  const s = await keys.stats();
  const all = await AccessKey.find({ revoked: false, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  page = Math.min(Math.max(0, page), pages - 1);
  const slice = all.slice(page * PAGE, page * PAGE + PAGE);

  const embed = new EmbedBuilder().setColor(0xed4245).setTitle(`${E.dash_shield_key} Dashboard Access Keys`)
    .setDescription(
      `**Active:** ${s.active}  •  **Expired:** ${s.expired}  •  **Revoked:** ${s.revoked}  •  **Total issued:** ${s.total}\n\u200b` +
      (slice.length ? '' : '\n*No active keys.*'))
    .setFooter({ text: `Page ${page + 1}/${pages} — passwords are never stored or shown again` });

  slice.forEach((k, i) => embed.addFields({
    name: `#${page * PAGE + i + 1} · ${k.label || 'no label'}`,
    value: `User: <@${k.userId}> (\`${k.userId}\`)\nScope: ${k.guildIds.length ? k.guildIds.map(g => `\`${g}\``).join(', ') : '**all servers**'}\n` +
           `Expires ${fmt(k.expiresAt)} · Logins: **${k.loginCount}** · Last: ${fmt(k.lastLoginAt)}${k.lastLoginIp ? ` (\`${k.lastLoginIp}\`)` : ''}\nStatus: ${statusOf(k)}`,
  }));

  const rows = [];
  for (let i = 0; i < slice.length; i += 4) {
    rows.push(new ActionRowBuilder().addComponents(slice.slice(i, i + 4).map((k, j) =>
      new ButtonBuilder().setCustomId(`access:revoke:${k._id}:${page}`).setStyle(ButtonStyle.Danger)
        .setLabel(`Revoke #${page * PAGE + i + j + 1}`))));
  }
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`access:page:${page - 1}`).setEmoji(E.dash_prev).setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
    new ButtonBuilder().setCustomId(`access:page:${page}`).setEmoji(E.dash_refresh).setLabel('Refresh').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`access:page:${page + 1}`).setEmoji(E.dash_next).setStyle(ButtonStyle.Secondary).setDisabled(page >= pages - 1),
    new ButtonBuilder().setCustomId('access:revokeall').setLabel('REVOKE ALL').setStyle(ButtonStyle.Danger).setDisabled(!all.length),
  ));
  return { embeds: [embed], components: rows };
}

module.exports = {
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('access')
    .setDescription('Owner only: manage exclusive dashboard access keys')
    .setContexts(0)
    .addSubcommand(s => s.setName('grant').setDescription('Issue dashboard credentials to a user')
      .addUserOption(o => o.setName('user').setDescription('Who gets access').setRequired(true))
      .addIntegerOption(o => o.setName('days').setDescription('Valid for N days (default 7, max 90)').setMinValue(1).setMaxValue(90))
      .addStringOption(o => o.setName('scope').setDescription('Which servers').addChoices(
        { name: 'This server only (default)', value: 'this' }, { name: 'Every server the bot is in', value: 'all' }))
      .addStringOption(o => o.setName('label').setDescription('Note for yourself (e.g. "co-owner")').setMaxLength(60))
      .addBooleanOption(o => o.setName('dm').setDescription('DM the credentials to the user')))
    .addSubcommand(s => s.setName('list').setDescription('Show all keys with revoke buttons'))
    .addSubcommand(s => s.setName('count').setDescription('How many keys have been issued'))
    .addSubcommand(s => s.setName('revoke').setDescription('Instantly revoke a user\'s key')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))),

  async execute(interaction) {
    if (!isOwner(interaction.user.id))
      return interaction.reply({ content: notOwnerMessage(interaction.user.id), flags: EPHEMERAL });

    const sub = interaction.options.getSubcommand();

    if (sub === 'grant') {
      const user  = interaction.options.getUser('user');
      if (user.bot) return interaction.reply({ content: 'Bots cannot hold access keys.', flags: EPHEMERAL });
      const days  = interaction.options.getInteger('days') ?? 7;
      const scope = interaction.options.getString('scope') ?? 'this';
      const label = interaction.options.getString('label') ?? '';
      await interaction.deferReply({ flags: EPHEMERAL });

      const { doc, password } = await keys.grant({
        userId: user.id, grantedBy: interaction.user.id, days, label,
        guildIds: scope === 'all' ? [] : [interaction.guildId],
      });
      const url = process.env.DASHBOARD_URL || '(DASHBOARD_URL not set)';

      let dmNote = '';
      if (interaction.options.getBoolean('dm')) {
        const ok = await user.send({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`${E.dash_shield_key} Dashboard access`)
          .setDescription(`You have been granted dashboard access.\n\n**Login:** ${url}\n**User ID:** \`${user.id}\`\n**Password:** ||\`${password}\`||\n\nExpires <t:${Math.floor(doc.expiresAt / 1000)}:R>. Never share this.`)] }).then(() => true).catch(() => false);
        dmNote = ok ? `\n${E.dash_ok} Also sent to the user by DM.` : `\n${E.dash_warning} Could not DM the user (DMs closed).`;
      }
      return interaction.editReply({
        embeds: [new EmbedBuilder().setColor(0x3ba55d).setTitle(`${E.dash_shield_key} Access key issued`)
          .setDescription(
            `**Login page:** ${url}\n**User ID:** \`${user.id}\`\n**Password:** \`${password}\`\n\n` +
            `Expires <t:${Math.floor(doc.expiresAt / 1000)}:R> · Scope: ${scope === 'all' ? '**all servers**' : '**this server**'}\n` +
            `${E.dash_warning} This password is shown **once** and cannot be recovered. Any older key for this user was revoked.${dmNote}`)],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`access:revoke:${doc._id}:0`).setLabel('Revoke now').setStyle(ButtonStyle.Danger),
          ...(process.env.DASHBOARD_URL ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open dashboard').setEmoji(E.dash_link).setURL(process.env.DASHBOARD_URL.replace(/\/+$/, '') + (scope === 'all' ? '' : `/?g=${interaction.guildId}`))] : []))],
      });
    }

    if (sub === 'count') {
      const s = await keys.stats();
      return interaction.reply({ flags: EPHEMERAL, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`${E.dash_shield_key} Access key stats`)
        .setDescription(`**Total issued:** ${s.total}\n${E.dash_active} Active: **${s.active}**\n${E.dash_expired} Expired: **${s.expired}**\n${E.dash_revoked} Revoked: **${s.revoked}**`)] });
    }

    if (sub === 'list') return interaction.reply({ ...(await buildList(0)), flags: EPHEMERAL });

    if (sub === 'revoke') {
      const user = interaction.options.getUser('user');
      const n = await keys.revokeForUser(user.id, interaction.user.id);
      return interaction.reply({ content: n ? `${E.dash_revoked} Revoked ${n} key(s) for <@${user.id}>. Their sessions were terminated.` : 'That user has no active key.', flags: EPHEMERAL });
    }
  },

  /** Buttons: access:revoke:<id>:<page> · access:page:<n> · access:revokeall · access:revokeall_yes/no */
  async handleButton(interaction, args) {
    if (!isOwner(interaction.user.id))
      return interaction.reply({ content: notOwnerMessage(interaction.user.id), flags: EPHEMERAL });
    const [action, a, b] = args;

    if (action === 'revoke') {
      const doc = await keys.revoke(a, interaction.user.id);
      const list = await buildList(parseInt(b, 10) || 0);
      const note = doc ? `${E.dash_revoked} Revoked key for <@${doc.userId}> — sessions terminated.` : 'That key was already revoked.';
      // from the "grant" reply there is no list to refresh
      if (interaction.message.embeds[0]?.title?.includes('issued')) return interaction.update({ content: note, embeds: [], components: [] });
      return interaction.update({ content: note, ...list });
    }
    if (action === 'page') return interaction.update({ content: '', ...(await buildList(parseInt(a, 10) || 0)) });

    if (action === 'revokeall') {
      return interaction.update({ content: '', embeds: [new EmbedBuilder().setColor(0xed4245).setTitle('Revoke ALL access keys?')
        .setDescription('Every active key will be revoked and all key sessions terminated immediately.')],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('access:revokeall_yes').setLabel('Yes, revoke all').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('access:page:0').setLabel('Cancel').setStyle(ButtonStyle.Secondary))] });
    }
    if (action === 'revokeall_yes') {
      const n = await keys.revokeAll(interaction.user.id);
      return interaction.update({ content: `${E.dash_revoked} Revoked **${n}** key(s).`, ...(await buildList(0)) });
    }
  },
};
