// commands/xp/leaderboard.js
'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { levelFromXp } = require('../../utils/xpUtils');
const cfg    = require('../../config/config');
const E      = cfg.EMOJIS;

const PAGE_SIZE = cfg.LB_PAGE_SIZE;

async function buildPage(guildId, guildName, page, callerId, type = 'All-Time') {
  const xpField  = type === 'Weekly' ? 'weeklyXp' : type === 'Daily' ? 'dailyXp' : 'xp';
  const msgField = type === 'Weekly' ? 'weeklyMessageCount' : type === 'Daily' ? 'dailyMessageCount' : 'messageCount';

  const total = await User.countDocuments({ guildId, [xpField]: { $gt: 0 } });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safe  = Math.max(1, Math.min(page, pages));

  const users = await User.find({ guildId, [xpField]: { $gt: 0 } })
    .sort({ [xpField]: -1 })
    .skip((safe - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .lean();

  const entries = users.map(u => ({
    userId:       u.userId,
    xp:           u[xpField],
    level:        levelFromXp(u.xp).level,
    messageCount: u[msgField] ?? 0,
  }));

  const embed = Embed.leaderboard(guildName, entries, safe, pages, type, callerId);

  const prev = new ButtonBuilder()
    .setCustomId(`lb:${guildId}:${safe - 1}:${type}`)
    .setLabel('Prev').setEmoji(E.nav_prev)
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(safe <= 1);

  const next = new ButtonBuilder()
    .setCustomId(`lb:${guildId}:${safe + 1}:${type}`)
    .setLabel('Next').setEmoji(E.nav_next)
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(safe >= pages);

  const allBtn = new ButtonBuilder()
    .setCustomId(`lb:${guildId}:1:All-Time`)
    .setLabel('All-Time')
    .setStyle(type === 'All-Time' ? ButtonStyle.Primary : ButtonStyle.Secondary);

  const weekBtn = new ButtonBuilder()
    .setCustomId(`lb:${guildId}:1:Weekly`)
    .setLabel('Weekly')
    .setStyle(type === 'Weekly' ? ButtonStyle.Primary : ButtonStyle.Secondary);

  const dayBtn = new ButtonBuilder()
    .setCustomId(`lb:${guildId}:1:Daily`)
    .setLabel('Daily')
    .setStyle(type === 'Daily' ? ButtonStyle.Primary : ButtonStyle.Secondary);

  const row1 = new ActionRowBuilder().addComponents(prev, next);
  const row2 = new ActionRowBuilder().addComponents(allBtn, weekBtn, dayBtn);

  return { embed, components: [row1, row2] };
}

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases:  ['lb', 'top'],

  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription(`View the server XP leaderboard`)
    .addStringOption(o =>
      o.setName('type')
        .setDescription('Which leaderboard?')
        .setRequired(false)
        .addChoices(
          { name: 'All-Time', value: 'All-Time' },
          { name: 'Weekly',   value: 'Weekly'   },
          { name: 'Daily',    value: 'Daily'     },
        ))
    .addIntegerOption(o =>
      o.setName('page').setDescription('Page number').setMinValue(1).setRequired(false)),

  async execute(interaction) {
    await interaction.deferReply();
    const type = interaction.options.getString('type') ?? 'All-Time';
    const page = interaction.options.getInteger('page') ?? 1;
    const { embed, components } = await buildPage(interaction.guildId, interaction.guild.name, page, interaction.user.id, type);
    await interaction.editReply({ embeds: [embed], components });
  },

  async handleButton(interaction, [guildId, pageStr, type = 'All-Time']) {
    if (interaction.guildId !== guildId) return;
    await interaction.deferUpdate();
    const { embed, components } = await buildPage(guildId, interaction.guild.name, parseInt(pageStr) || 1, interaction.user.id, type);
    await interaction.editReply({ embeds: [embed], components });
  },

  async executePrefix(message, args) {
    const type = ['weekly', 'daily'].includes(args[0]?.toLowerCase())
      ? args[0].charAt(0).toUpperCase() + args[0].slice(1).toLowerCase()
      : 'All-Time';
    const { embed, components } = await buildPage(message.guildId, message.guild.name, 1, message.author.id, type);
    await message.reply({ embeds: [embed], components });
  },
};
