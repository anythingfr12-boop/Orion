// ─────────────────────────────────────────────────────────────────────────────
//   /dashboard — gives managers a direct link to this server's dashboard
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionsBitField } = require('discord.js');
const { getConfig } = require('../../utils/guildConfig');
const { isOwner }   = require('../../utils/owners');
const E = require('../../config/config').EMOJIS;

async function build(member) {
  const base = (process.env.DASHBOARD_URL || '').replace(/\/+$/, '');
  if (!base) return { error: 'The dashboard is not configured yet (DASHBOARD_URL is missing).' };

  const conf = await getConfig(member.guild.id);
  const allowed = member.id === member.guild.ownerId
    || member.permissions.has(PermissionsBitField.Flags.Administrator)
    || member.permissions.has(PermissionsBitField.Flags.ManageGuild)
    || member.roles.cache.some(r => conf.managerRoleIds.includes(r.id));
  if (!allowed) return { error: 'You need **Manage Server**, Administrator or a dashboard **Manager role** to use the dashboard.' };

  const url = `${base}/?g=${member.guild.id}`;
  const lines = [
    `${E.dash_shield} Manage **${member.guild.name}** — modules, automod, logging, tickets, command permissions and more.`,
    `\n${E.dash_link} Log in with Discord and you will land directly on this server.`,
  ];
  if (isOwner(member.id)) lines.push(`\n${E.dash_shield_key} Owner: give someone exclusive access with \`/access grant\`.`);
  return {
    embed: new EmbedBuilder().setColor(0x3d8bfd).setTitle(`${E.dash_shield} Dashboard`).setDescription(lines.join('\n')),
    row: new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open dashboard').setEmoji(E.dash_link).setURL(url)),
  };
}

module.exports = {
  cooldown: 5,
  data: new SlashCommandBuilder().setName('dashboard').setDescription('Get the link to this server\'s web dashboard').setContexts(0),

  async execute(interaction) {
    const r = await build(interaction.member);
    if (r.error) return interaction.reply({ content: r.error, flags: MessageFlags.Ephemeral });
    return interaction.reply({ embeds: [r.embed], components: [r.row], flags: MessageFlags.Ephemeral });
  },

  async executePrefix(message) {
    const r = await build(message.member);
    if (r.error) return message.reply(r.error);
    return message.reply({ embeds: [r.embed], components: [r.row] });
  },
};
