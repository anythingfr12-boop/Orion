'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;
module.exports = {
  aliases: ['slow'],
  data: new SlashCommandBuilder().setName('slowmode').setDescription(`Set channel slowmode`)
    .addIntegerOption(o => o.setName('seconds').setDescription('Slowmode seconds (0 = disable)').setRequired(true).setMinValue(0).setMaxValue(21600)),
  async execute(interaction) {
    const isMod = await can(interaction.member, 'slowmode');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission','You need the mod role.')], flags: MessageFlags.Ephemeral });
    const secs = interaction.options.getInteger('seconds');
    await interaction.channel.setRateLimitPerUser(secs);
    await interaction.reply({ embeds: [Embed.success('Slowmode', secs === 0
      ? `${E.unlock} Slowmode disabled.`
      : `${E.clock} Slowmode set to **${secs}s**.`)] });
  },
  async executePrefix(message, args) {
    const isMod = await can(message.member, 'slowmode');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission','')] });
    const secs = Math.min(parseInt(args[0]) || 0, 21600);
    await message.channel.setRateLimitPerUser(secs);
    await message.reply({ embeds: [Embed.success('Slowmode', `${E.clock} Set to **${secs}s**.`)] });
  },
};
