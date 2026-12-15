// commands/utility/membercount.js
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases: ['members', 'mc', 'mcount'],

  data: new SlashCommandBuilder()
    .setName('membercount')
    .setDescription(`View the current member count breakdown for this server`),

  async execute(interaction) {
    if (interaction.guild.memberCount <= 2000) await interaction.guild.members.fetch().catch(() => {});
    await interaction.reply({ embeds: [buildEmbed(interaction.guild)] });
  },

  async executePrefix(message) {
    if (message.guild.memberCount <= 2000) await message.guild.members.fetch().catch(() => {});
    await message.reply({ embeds: [buildEmbed(message.guild)] });
  },
};

function buildEmbed(guild) {
  const members  = guild.members.cache;
  const total    = guild.memberCount;
  const humans   = members.filter(m => !m.user.bot).size;
  const bots     = members.filter(m => m.user.bot).size;
  const online   = members.filter(m => m.presence?.status === 'online').size;
  const idle     = members.filter(m => m.presence?.status === 'idle').size;
  const dnd      = members.filter(m => m.presence?.status === 'dnd').size;
  const offline  = humans - (online + idle + dnd);

  const bar = (n, t, len = 20) => {
    const filled = Math.round((n / Math.max(t, 1)) * len);
    return `${'█'.repeat(filled)}${'░'.repeat(len - filled)}`;
  };

  return Embed.raw(cfg.COLORS.SERVER)
    .setTitle(`${E.members}  Member Count  —  ${guild.name}`)
    .setThumbnail(guild.iconURL({ dynamic: true, size: 128 }) ?? null)
    .addFields(
      { name: `${E.members}  Total Members`,  value: `**${total.toLocaleString()}**`,   inline: true },
      { name: `${E.user}  Humans`,            value: `**${humans.toLocaleString()}**`,  inline: true },
      { name: `${E.robot}  Bots`,             value: `**${bots.toLocaleString()}**`,    inline: true },
      ...(cfg.USE_PRESENCE ? [
        { name: '\u200b', value: '\u200b', inline: false },
        { name: `${E.online}  Online`,                  value: `**${online}**`,  inline: true },
        { name: `${E.status_idle}  Idle`,                    value: `**${idle}**`,    inline: true },
        { name: `${E.status_dnd}  Do Not Disturb`,          value: `**${dnd}**`,     inline: true },
        { name: `${E.status_offline}  Offline`,                 value: `**${offline >= 0 ? offline : '?'}**`, inline: true },
      ] : []),
      { name: `${E.boost}  Boost Level`,     value: `Level **${guild.premiumTier}** (${guild.premiumSubscriptionCount ?? 0} boosts)`, inline: true },
      { name: '\u200b', value: '\u200b', inline: false },
      { name: `${E.info}  Human Ratio`,       value: `\`${bar(humans, total)}\` **${Math.round((humans / Math.max(total, 1)) * 100)}%**`, inline: false },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  ${guild.name}` })
    .setTimestamp();
}
