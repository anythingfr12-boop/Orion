// commands/xp/setlevel.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { xpForLevel, levelFromXp } = require('../../utils/xpUtils');
const { isXpManagerOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

// Calculate total XP needed to be exactly at the start of a given level
function totalXpForLevel(level) {
  let total = 0;
  for (let i = 0; i < level; i++) total += xpForLevel(i);
  return total;
}

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['lvlset'],

  data: new SlashCommandBuilder()
    .setName('setlevel')
    .setDescription(`Set a member's level directly`)
    .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
    .addIntegerOption(o => o.setName('level').setDescription('Level to set (0–500)').setRequired(true).setMinValue(0).setMaxValue(500)),

  async execute(interaction) {
    if (!await isXpManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)], flags: MessageFlags.Ephemeral });

    const target   = interaction.options.getMember('user');
    const newLevel = interaction.options.getInteger('level');
    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'Member not found.')], flags: MessageFlags.Ephemeral });
    if (target.user.bot) return interaction.reply({ embeds: [Embed.error('Invalid', "Can't set level for bots.")], flags: MessageFlags.Ephemeral });

    const newXp = totalXpForLevel(newLevel);
    await User.findOneAndUpdate(
      { userId: target.id, guildId: interaction.guildId },
      { $set: { xp: newXp, level: newLevel, weeklyXp: 0, dailyXp: 0 } },
      { upsert: true, setDefaultsOnInsert: true },
    );

    return interaction.reply({
      embeds: [Embed.success('Level Set',
        `${E.levelup}  Set **${target.user.tag}**'s level to **${newLevel}**.\n` +
        `${E.xp}  Total XP set to **${newXp.toLocaleString()}**.`,
      ).setThumbnail(target.user.displayAvatarURL({ size: 64 }))],
    });
  },

  async executePrefix(message, args) {
    if (!await isXpManagerOrAdmin(message.member, message.guildId))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)] });

    const target   = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    const newLevel = parseInt(args[1] ?? args[0]);

    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`setlevel <@user> <level>\``)] });
    if (isNaN(newLevel) || newLevel < 0 || newLevel > 500) return message.reply({ embeds: [Embed.warn('Invalid Level', `${E.warn}  Level must be between 0 and 500.`)] });

    const newXp = totalXpForLevel(newLevel);
    await User.findOneAndUpdate(
      { userId: target.id, guildId: message.guildId },
      { $set: { xp: newXp, level: newLevel, weeklyXp: 0, dailyXp: 0 } },
      { upsert: true, setDefaultsOnInsert: true },
    );

    return message.reply({
      embeds: [Embed.success('Level Set',
        `${E.levelup}  Set **${target.user.tag}**'s level to **${newLevel}**.\n${E.xp}  Total XP: **${newXp.toLocaleString()}**.`,
      )],
    });
  },
};
