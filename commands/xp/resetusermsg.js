// commands/xp/resetusermsg.js
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { isXpManagerOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['resetmsg', 'clearmsg'],

  data: new SlashCommandBuilder()
    .setName('resetusermsg')
    .setDescription(`Reset the message count for a specific member`)
    .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
    .addStringOption(o => o.setName('type').setDescription('Which message count to reset').setRequired(false)
      .addChoices(
        { name: 'All (total)', value: 'all' },
        { name: 'Daily only', value: 'daily' },
        { name: 'Weekly only', value: 'weekly' },
      )),

  async execute(interaction) {
    if (!await isXpManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    const type   = interaction.options.getString('type') ?? 'all';

    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'That member is not in this server.')], flags: MessageFlags.Ephemeral });
    if (target.user.bot) return interaction.reply({ embeds: [Embed.error('Invalid', "Bots have no message count.")], flags: MessageFlags.Ephemeral });

    const updates = _getResetFields(type);
    await User.updateOne({ userId: target.id, guildId: interaction.guildId }, { $set: updates });

    const label = type === 'all' ? 'all message counts' : `${type} message count`;
    return interaction.reply({
      embeds: [Embed.success('Message Count Reset', `${E.messages}  Reset **${label}** for ${target}.`)],
    });
  },

  async executePrefix(message, args) {
    if (!await isXpManagerOrAdmin(message.member, message.guildId))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`resetusermsg <@user> [all|daily|weekly]\``)] });

    const type = ['all','daily','weekly'].includes(args[1]) ? args[1] : 'all';
    const updates = _getResetFields(type);
    await User.updateOne({ userId: target.id, guildId: message.guildId }, { $set: updates });

    const label = type === 'all' ? 'all message counts' : `${type} message count`;
    return message.reply({ embeds: [Embed.success('Message Count Reset', `${E.messages}  Reset **${label}** for ${target}.`)] });
  },
};

function _getResetFields(type) {
  if (type === 'daily')  return { dailyMessageCount: 0 };
  if (type === 'weekly') return { weeklyMessageCount: 0 };
  return { messageCount: 0, dailyMessageCount: 0, weeklyMessageCount: 0 };
}
