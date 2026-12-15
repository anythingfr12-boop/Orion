// commands/config/setroleicon.js  —  Set a Discord role icon from an emoji
//   /setroleicon role:@Role emoji:🔥
//   !setroleicon <roleid | @role> <emoji>      (emoji = unicode or custom; "none" removes)
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { isBotAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

const CUSTOM_RE  = /^<(a?):([\w~]{2,32}):(\d{17,22})>$/;
const UNICODE_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u;
const CLEAR_WORDS = ['none', 'remove', 'clear', 'off', 'reset'];

async function canManage(member) {
  if (await isBotAdmin(member.id)) return true;
  return member.permissions.has(PermissionsBitField.Flags.ManageRoles)
      || member.permissions.has(PermissionsBitField.Flags.Administrator);
}

// Returns a user-facing {error} or {ok, summary}
async function applyIcon(guild, member, role, raw) {
  if (!role || role.id === guild.id)
    return { error: 'Pick a real role (not @everyone).' };
  if (role.managed)
    return { error: 'That role is managed by an integration/bot and cannot be edited.' };

  const me = guild.members.me ?? await guild.members.fetchMe();
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles))
    return { error: 'I need the **Manage Roles** permission.' };
  if (!role.editable)
    return { error: `My highest role must be **above** <@&${role.id}>. Move my role higher in Server Settings → Roles.` };
  if (guild.ownerId !== member.id && !(await isBotAdmin(member.id)) &&
      member.roles.highest.comparePositionTo(role) <= 0)
    return { error: `You can only edit roles **below** your own highest role.` };

  const text = (raw ?? '').trim();
  if (!text) return { error: 'Give me an emoji (or `none` to remove the icon).' };

  // ── remove ──
  if (CLEAR_WORDS.includes(text.toLowerCase())) {
    await role.edit({ icon: null, unicodeEmoji: null, reason: `Role icon removed by ${member.user.tag}` });
    return { ok: true, summary: `${E.delete}  Removed the icon from <@&${role.id}>.` };
  }

  // Role icons need Server Boost level 2 (ROLE_ICONS feature)
  if (!guild.features.includes('ROLE_ICONS'))
    return { error: 'This server can\'t use role icons yet — they unlock at **Boost Level 2** (the `ROLE_ICONS` feature).' };

  // ── custom emoji → fetch its image and upload as the role icon ──
  const custom = CUSTOM_RE.exec(text);
  if (custom) {
    const [, animated, name, id] = custom;
    const res = await fetch(`https://cdn.discordapp.com/emojis/${id}.png?size=128`).catch(() => null);
    if (!res || !res.ok) return { error: `Couldn't download that custom emoji (\`${name}\`).` };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 256 * 1024) return { error: 'That emoji image is over the 256 KB role-icon limit.' };
    await role.edit({ icon: buf, unicodeEmoji: null, reason: `Role icon set by ${member.user.tag}` });
    return { ok: true, summary: `${E.success}  Set <@&${role.id}>'s icon to :${name}:${animated ? ' *(animated emoji → static icon, Discord role icons can\'t animate)*' : ''}` };
  }

  // ── unicode emoji ──
  if (UNICODE_RE.test(text) && [...text].length <= 12) {
    await role.edit({ unicodeEmoji: text, icon: null, reason: `Role icon set by ${member.user.tag}` });
    return { ok: true, summary: `${E.success}  Set <@&${role.id}>'s icon to ${text}` };
  }

  return { error: 'That doesn\'t look like an emoji. Use a normal emoji like `🔥` or a custom one like `<:name:123456789012345678>`.' };
}

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  aliases:  ['roleicon', 'sri'],

  data: new SlashCommandBuilder()
    .setName('setroleicon')
    .setDescription('Set a role\'s icon from an emoji (needs Boost Level 2)')
    .addRoleOption(o => o.setName('role').setDescription('Role to change').setRequired(true))
    .addStringOption(o => o.setName('emoji').setDescription('Emoji to use (or "none" to remove the icon)').setRequired(true)),

  async execute(interaction) {
    if (!await canManage(interaction.member))
      return interaction.reply({ embeds: [Embed.noPermission('Manage Roles')], flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    try {
      const r = await applyIcon(interaction.guild, interaction.member,
        interaction.options.getRole('role'), interaction.options.getString('emoji'));
      return interaction.editReply({ embeds: [r.error ? Embed.error('Role Icon', r.error) : Embed.success('Role Icon Updated', r.summary)] });
    } catch (err) {
      return interaction.editReply({ embeds: [Embed.error('Role Icon Failed', `\`${err.message}\``)] });
    }
  },

  async executePrefix(message, args) {
    if (!await canManage(message.member))
      return message.reply({ embeds: [Embed.noPermission('Manage Roles')] });
    if (args.length < 2)
      return message.reply({ embeds: [Embed.missingArgs('setroleicon', '!setroleicon <roleid | @role> <emoji | none>')] });

    const idArg = args[0].replace(/[<@&>]/g, '');
    const role  = message.mentions.roles.first()
      ?? message.guild.roles.cache.get(idArg)
      ?? await message.guild.roles.fetch(idArg).catch(() => null);
    if (!role) return message.reply({ embeds: [Embed.error('Role Not Found', `No role matches \`${args[0]}\`.`)] });

    try {
      const r = await applyIcon(message.guild, message.member, role, args.slice(1).join(' '));
      return message.reply({ embeds: [r.error ? Embed.error('Role Icon', r.error) : Embed.success('Role Icon Updated', r.summary)] });
    } catch (err) {
      return message.reply({ embeds: [Embed.error('Role Icon Failed', `\`${err.message}\``)] });
    }
  },
};
