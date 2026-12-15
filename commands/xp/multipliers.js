// commands/xp/multipliers.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed      = require('../../utils/embedBuilder');
const GuildModel = require('../../models/Guild');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['xpmults', 'xpmultipliers'],

  data: new SlashCommandBuilder()
    .setName('multipliers')
    .setDescription(`View all XP role multipliers set for this server`),

  async execute(interaction) {
    await _show(interaction, interaction.guildId, false);
  },

  async executePrefix(message) {
    await _show(message, message.guildId, true);
  },
};

async function _show(ctx, guildId, isPrefix) {
  const guild = await GuildModel.findOne({ guildId }, 'xpMultipliers').lean();
  const mults = guild?.xpMultipliers ?? [];

  if (!mults.length) {
    const embed = Embed.info('XP Multipliers', `${E.info}  No XP role multipliers are configured.\n${E.sparkle}  Use \`/setxpmultiplier <@role> <multiplier>\` to add one.`);
    return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed] });
  }

  const sorted = [...mults].sort((a, b) => b.multiplier - a.multiplier);
  const desc = sorted.map((m, i) =>
    `${E.posEmoji ? '' : `**${i + 1}.**`}  <@&${m.roleId}>  ${E.xp}  **${m.multiplier}x XP**`,
  ).join('\n');

  const embed = Embed.raw(cfg.COLORS.XP)
    .setTitle(`${E.sparkle}  XP Role Multipliers`)
    .setDescription(`${E.info}  Members with these roles earn boosted XP per message.\n\u200b\n${desc}`)
    .addFields(
      { name: `${E.fire}  Total Multipliers`,  value: `**${mults.length}**`, inline: true },
      { name: `${E.crown}  Highest Boost`,     value: `**${Math.max(...mults.map(m => m.multiplier))}x**`, inline: true },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Highest role multiplier applies` })
    .setTimestamp();

  return isPrefix ? ctx.reply({ embeds: [embed] }) : ctx.reply({ embeds: [embed] });
}
