// commands/utility/avatar.js
'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases:  ['av', 'pfp', 'icon'],
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription(`View someone's avatar`)
    .addUserOption(o => o.setName('user').setDescription('User whose avatar to show').setRequired(false)),

  async execute(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const member = interaction.guild.members.cache.get(target.id);
    const avatarUrl = member?.displayAvatarURL({ dynamic: true, size: 4096 }) ?? target.displayAvatarURL({ dynamic: true, size: 4096 });
    const globalUrl = target.displayAvatarURL({ dynamic: true, size: 4096 });

    const embed = Embed.raw(cfg.COLORS.UTILITY)
      .setTitle(`${E.avatar}  Avatar  —  ${target.username}`)
      .setDescription(
        `${member?.displayAvatarURL() !== globalUrl && member?.displayAvatarURL()
          ? `${E.server}  [Server Avatar](${avatarUrl})  •  ${E.user}  [Global Avatar](${globalUrl})`
          : `${E.link}  [Full Resolution](${avatarUrl})`
        }`
      )
      .setImage(avatarUrl);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Open Full Size').setStyle(ButtonStyle.Link).setURL(avatarUrl),
    );
    if (member?.displayAvatarURL() !== globalUrl && member?.displayAvatarURL()) {
      row.addComponents(new ButtonBuilder().setLabel('Global Avatar').setStyle(ButtonStyle.Link).setURL(globalUrl));
    }

    await interaction.reply({ embeds: [embed], components: [row] });
  },

  async executePrefix(message, args) {
    const target = message.mentions.users.first() ??
      (args[0] ? await message.client.users.fetch(args[0]).catch(() => null) : null) ??
      message.author;
    const member = message.guild.members.cache.get(target.id);
    const avatarUrl = member?.displayAvatarURL({ dynamic: true, size: 4096 }) ?? target.displayAvatarURL({ dynamic: true, size: 4096 });

    const embed = Embed.raw(cfg.COLORS.UTILITY)
      .setTitle(`${E.avatar}  Avatar  —  ${target.username}`)
      .setDescription(`[Full Resolution](${avatarUrl})`)
      .setImage(avatarUrl);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Open Full Size').setStyle(ButtonStyle.Link).setURL(avatarUrl),
    );

    await message.reply({ embeds: [embed], components: [row] });
  },
};
