// commands/utility/roleinfo.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

const PERM_NAMES = {
  Administrator: 'Administrator',
  ManageGuild: 'Manage Server',
  ManageChannels: 'Manage Channels',
  ManageRoles: 'Manage Roles',
  ManageMessages: 'Manage Messages',
  ManageNicknames: 'Manage Nicknames',
  KickMembers: 'Kick Members',
  BanMembers: 'Ban Members',
  MentionEveryone: 'Mention @everyone',
  ModerateMembers: 'Timeout Members',
  ManageEmojisAndStickers: 'Manage Emojis',
  ViewAuditLog: 'View Audit Log',
};

module.exports = {
  cooldown: cfg.COOLDOWNS.UTILITY,
  aliases: ['role', 'ri'],

  data: new SlashCommandBuilder()
    .setName('roleinfo')
    .setDescription(`View detailed information about a role`)
    .addRoleOption(o => o.setName('role').setDescription('Role to inspect').setRequired(true)),

  async execute(interaction) {
    const role = interaction.options.getRole('role');
    await interaction.reply({ embeds: [buildEmbed(role, interaction.guild)] });
  },

  async executePrefix(message, args) {
    const role = message.mentions.roles.first() ??
      (args[0] ? message.guild.roles.cache.find(r => r.name.toLowerCase().includes(args.join(' ').toLowerCase())) : null);
    if (!role) return message.reply({ embeds: [Embed.warn('No Role', `${E.warn}  Mention a role or provide its name.`)] });
    await message.reply({ embeds: [buildEmbed(role, message.guild)] });
  },
};

function buildEmbed(role, guild) {
  const members = guild.members.cache.filter(m => m.roles.cache.has(role.id));
  const keyPerms = Object.entries(PERM_NAMES)
    .filter(([perm]) => role.permissions.has(PermissionsBitField.Flags[perm]))
    .map(([, label]) => label);

  const hexColor = `#${role.color.toString(16).padStart(6, '0').toUpperCase()}`;

  return Embed.raw(role.color || cfg.COLORS.DEFAULT)
    .setTitle(`${E.role}  Role Info  —  ${role.name}`)
    .addFields(
      { name: `${E.id}  Role ID`,         value: `\`${role.id}\``,                                                    inline: true  },
      { name: `${E.calendar}  Created`,   value: `<t:${Math.floor(role.createdTimestamp / 1000)}:F>`,                 inline: false },
      { name: `${E.members}  Members`,    value: `**${members.size.toLocaleString()}**`,                               inline: true  },
      { name: `${E.pin}  Position`,       value: `**#${role.position}** / ${guild.roles.cache.size}`,                 inline: true  },
      { name: `${E.palette}  Color`,               value: role.color ? hexColor : '*(default)*',                                inline: true  },
      { name: `${E.info}  Mentionable`,   value: role.mentionable ? `${E.yes} Yes` : `${E.no} No`,                               inline: true  },
      { name: `${E.shield}  Hoisted`,     value: role.hoist ? `${E.yes} Yes (shown separately)` : `${E.no} No`,                  inline: true  },
      { name: `${E.robot}  Managed`,      value: role.managed ? `${E.yes} (bot/integration role)` : `${E.no} No`,                inline: true  },
      { name: `${E.lock}  Key Permissions`, value: keyPerms.length ? keyPerms.slice(0, 8).map(p => `\`${p}\``).join(', ') : '*(none)*', inline: false },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Role: ${role.name}` })
    .setTimestamp();
}
