// commands/xp/addxp.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { levelFromXp } = require('../../utils/xpUtils');
const { isXpManagerOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['givexp', 'grantxp'],

  data: new SlashCommandBuilder()
    .setName('addxp')
    .setDescription(`Add XP to a member`)
    .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount of XP to add (1–100,000)').setRequired(true).setMinValue(1).setMaxValue(100_000)),

  async execute(interaction) {
    if (!await isXpManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator** to use this command.`)], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    const amount = interaction.options.getInteger('amount');

    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'That member is not in this server.')], flags: MessageFlags.Ephemeral });
    if (target.user.bot) return interaction.reply({ embeds: [Embed.error('Invalid', "You cannot add XP to a bot.")], flags: MessageFlags.Ephemeral });

    const before = await User.findOne({ userId: target.id, guildId: interaction.guildId }).lean();
    const oldXp = before?.xp ?? 0;

    const updated = await User.findOneAndUpdate(
      { userId: target.id, guildId: interaction.guildId },
      { $inc: { xp: amount } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    const { level: oldLevel } = levelFromXp(oldXp);
    const { level: newLevel } = levelFromXp(updated.xp);

    if (newLevel > oldLevel) await updated.updateOne({ $set: { level: newLevel } });

    return interaction.reply({
      embeds: [Embed.success('XP Added', `${E.xp}  Added **${amount.toLocaleString()} XP** to ${target}.\n${E.star}  New total: **${updated.xp.toLocaleString()} XP** (Level **${newLevel}**)`).setThumbnail(target.user.displayAvatarURL({ size: 64 }))],
    });
  },

  async executePrefix(message, args) {
    if (!await isXpManagerOrAdmin(message.member, message.guildId))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`addxp <@user> <amount>\``)] });
    if (target.user.bot) return message.reply({ embeds: [Embed.error('Invalid', "You cannot add XP to a bot.")] });

    const amount = parseInt(args[1] || args[0]);
    if (!amount || isNaN(amount) || amount < 1 || amount > 100_000)
      return message.reply({ embeds: [Embed.warn('Invalid Amount', `${E.warn}  Provide a valid XP amount (1–100,000).`)] });

    const before = await User.findOne({ userId: target.id, guildId: message.guildId }).lean();
    const oldXp = before?.xp ?? 0;

    const updated = await User.findOneAndUpdate(
      { userId: target.id, guildId: message.guildId },
      { $inc: { xp: amount } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    const { level: oldLevel } = levelFromXp(oldXp);
    const { level: newLevel } = levelFromXp(updated.xp);
    if (newLevel > oldLevel) await updated.updateOne({ $set: { level: newLevel } });

    return message.reply({
      embeds: [Embed.success('XP Added', `${E.xp}  Added **${amount.toLocaleString()} XP** to ${target}.\n${E.star}  New total: **${updated.xp.toLocaleString()} XP** (Level **${newLevel}**)`)],
    });
  },
};
