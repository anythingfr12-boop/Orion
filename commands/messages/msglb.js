// commands/messages/msglb.js  —  Message leaderboard with page buttons
//   daily  = today's counted messages, resets 12:00 AM IST
//   total  = all-time
'use strict';
const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { getBoard, nextResetMs } = require('../../utils/msgCounter');
const cfg  = require('../../config/config');
const E    = cfg.EMOJIS;
const PAGE = cfg.LB_PAGE_SIZE || 10;

function pos(rank) {
  if (rank === 1) return E.pos1;
  if (rank === 2) return E.pos2;
  if (rank === 3) return E.pos3;
  return `\`#${rank}\``;
}

// customId = msglb:<type>:<page>:<ownerId>:<role>   (stateless, so buttons survive restarts)
// <role> keeps every button's id unique — Discord rejects two buttons with the same custom_id
// (e.g. ⏮ and ◀ both pointing at page 1).
const id = (type, page, owner, role) => `msglb:${type}:${page}:${owner}:${role}`;

function buildRow(type, page, pages, owner) {
  const other = type === 'daily' ? 'total' : 'daily';
  const btn = (cid, label, disabled, style = ButtonStyle.Secondary, emoji = null) => {
    const b = new ButtonBuilder().setCustomId(cid).setStyle(style).setDisabled(disabled);
    if (label) b.setLabel(label);
    if (emoji) b.setEmoji(emoji);
    return b;
  };
  return new ActionRowBuilder().addComponents(
    btn(id(type, 1, owner, 'first'),                         null, page <= 1, ButtonStyle.Secondary, E.nav_first),
    btn(id(type, Math.max(1, page - 1), owner, 'prev'),      null, page <= 1, ButtonStyle.Secondary, E.nav_prev),
    btn(id(other, 1, owner, 'switch'), type === 'daily' ? 'All-Time' : 'Daily', false, ButtonStyle.Primary),
    btn(id(type, Math.min(pages, page + 1), owner, 'next'),  null, page >= pages, ButtonStyle.Secondary, E.nav_next),
    btn(id(type, pages, owner, 'last'),                      null, page >= pages, ButtonStyle.Secondary, E.nav_last),
  );
}

async function build(guildId, type, page, owner) {
  let { total, rows } = await getBoard(guildId, type, page, PAGE);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  if (page > pages) { page = pages; ({ rows } = await getBoard(guildId, type, page, PAGE)); }
  page = Math.max(1, page);

  const daily = type === 'daily';
  const head  = daily
    ? `${E.clock}  Resets <t:${Math.floor(nextResetMs() / 1000)}:R> — daily reset at **12:00 AM IST**\n\n`
    : '';
  const body = rows.length
    ? rows.map((r, i) => `${pos((page - 1) * PAGE + i + 1)}  <@${r.userId}> — **${r.count.toLocaleString()}**`).join('\n')
    : (daily ? 'Nobody has a counted message yet today.' : 'No counted messages yet.');

  const embed = Embed.info('', head + body)
    .setTitle(`${E.trophy}  ${daily ? 'Daily' : 'All-Time'} Message Leaderboard`)
    .setFooter({ text: `✦ ${cfg.BOT_NAME}  •  Page ${page}/${pages}  •  ${total.toLocaleString()} ranked` });

  return { embeds: [embed], components: [buildRow(type, page, pages, owner)] };
}

// Called from events/interactionCreate.js for any button whose customId starts with "msglb:"
async function handleButton(interaction) {
  const [, type, pageStr, ownerId] = interaction.customId.split(':');
  if (interaction.user.id !== ownerId) {
    return interaction.reply({
      embeds: [Embed.warn('Not Your Menu', `${E.info}  Only <@${ownerId}> can flip these pages. Use \`/msglb\` to open your own.`)],
      flags: MessageFlags.Ephemeral,
    });
  }
  const page = Math.max(1, parseInt(pageStr, 10) || 1);
  await interaction.update(await build(interaction.guildId, type === 'total' ? 'total' : 'daily', page, ownerId));
}

module.exports = {
  handleButton,
  data: new SlashCommandBuilder()
    .setName('msglb')
    .setDescription('Message leaderboard — daily (resets 12:00 AM IST) or all-time')
    .addStringOption(o => o.setName('type').setDescription('Which board (default: daily)')
      .addChoices({ name: 'Daily (resets 12:00 AM IST)', value: 'daily' }, { name: 'All-time', value: 'total' }))
    .addIntegerOption(o => o.setName('page').setDescription('Page number').setMinValue(1)),
  aliases: ['msglead', 'msgleaderboard', 'mlb'],

  async execute(interaction) {
    const type = interaction.options.getString('type') ?? 'daily';
    const page = interaction.options.getInteger('page') ?? 1;
    await interaction.reply(await build(interaction.guildId, type, page, interaction.user.id));
  },

  async executePrefix(message, args) {
    let type = 'daily', page = 1;
    for (const a of args) {
      const l = a.toLowerCase();
      if (['daily', 'today', 'day', 'd'].includes(l)) type = 'daily';
      else if (['total', 'all', 'alltime', 'all-time', 'overall', 't'].includes(l)) type = 'total';
      else if (/^\d+$/.test(a)) page = Math.max(1, parseInt(a, 10));
    }
    await message.reply(await build(message.guildId, type, page, message.author.id));
  },
};
