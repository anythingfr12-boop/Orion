// commands/utility/botinfo.js
'use strict';
const { SlashCommandBuilder, version: djsVersion } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60) % 60;
  const h = Math.floor(s / 3600) % 24;
  const d = Math.floor(s / 86_400);
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (!parts.length) parts.push(`${s}s`);
  return parts.join(' ');
}

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases: ['about', 'info', 'bi'],

  data: new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription(`View detailed information about the bot`),

  async execute(interaction) {
    await interaction.reply({ embeds: [buildEmbed(interaction.client)] });
  },

  async executePrefix(message) {
    await message.reply({ embeds: [buildEmbed(message.client)] });
  },
};

function buildEmbed(client) {
  const memMB   = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1);
  const uptime  = formatUptime(client.uptime ?? 0);
  const cmdCount = client.commands?.size ?? 0;
  const guilds  = client.guilds.cache.size;
  const users   = client.guilds.cache.reduce((acc, g) => acc + g.memberCount, 0);
  const ping    = client.ws.ping;
  const nodeVer = process.version;

  return Embed.raw(cfg.COLORS.DEFAULT)
    .setTitle(`${E.robot}  Bot Info  —  ${cfg.BOT_NAME}`)
    .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
    .setDescription(`${E.sparkle}  A premium, high-performance Discord bot built with **discord.js v${djsVersion}**.`)
    .addFields(
      { name: `${E.id}  Bot ID`,           value: `\`${client.user.id}\``,           inline: true  },
      { name: `${E.server}  Servers`,      value: `**${guilds.toLocaleString()}**`,   inline: true  },
      { name: `${E.members}  Users`,       value: `**${users.toLocaleString()}**`,    inline: true  },
      { name: `${E.ping}  API Latency`,    value: `**${ping}ms**`,                   inline: true  },
      { name: `${E.clock}  Uptime`,        value: `**${uptime}**`,                   inline: true  },
      { name: `${E.config}  Commands`,     value: `**${cmdCount}** loaded`,           inline: true  },
      { name: `${E.robot}  Node.js`,       value: `\`${nodeVer}\``,                  inline: true  },
      { name: `${E.sparkle}  discord.js`,  value: `\`v${djsVersion}\``,              inline: true  },
      { name: `${E.fire}  Memory Usage`,   value: `**${memMB} MB**`,                 inline: true  },
      { name: `${E.calendar}  Bot Since`,  value: `<t:${Math.floor(client.user.createdTimestamp / 1000)}:F>`, inline: false },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Powered by discord.js v${djsVersion}` })
    .setTimestamp();
}
