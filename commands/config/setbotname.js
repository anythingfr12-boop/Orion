// commands/config/setbotname.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed     = require('../../utils/embedBuilder');
const BotConfig = require('../../models/BotConfig');
const cfg       = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setbotname')
    .setDescription(`Change the bot's display name in embeds`)
    .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
    .addStringOption(o => o.setName('name').setDescription('New bot name (shown in embed footers)').setRequired(true).setMaxLength(32)),

  async execute(interaction) {
    const name = interaction.options.getString('name');
    await BotConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: { botName: name } },
      { upsert: true },
    );
    // Update runtime
    cfg.BOT_NAME = name;
    await interaction.reply({
      embeds: [Embed.success('Bot Name Updated',
        `${E.config}  The bot will now display as **${name}** in all embed footers.\n${E.info}  Restart not required.`)],
      flags: MessageFlags.Ephemeral,
    });
  },

  async executePrefix(message, args) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return message.reply({ embeds: [Embed.error('No Permission', 'Administrator only.')] });
    const name = args.join(' ').trim();
    if (!name) return message.reply({ embeds: [Embed.error('Missing', 'Provide a name.')] });
    await BotConfig.findOneAndUpdate({ key: 'global' }, { $set: { botName: name } }, { upsert: true });
    cfg.BOT_NAME = name;
    await message.reply({ embeds: [Embed.success('Bot Name Updated', `${E.config}  Now displaying as **${name}**.`)] });
  },
};
