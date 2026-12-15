// commands/config/setgwyroles.js  —  Bonus-entry roles: add / remove (by role OR role ID) / toggle / list
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const { tempReply } = require('../../utils/tempReply');
const Guild = require('../../models/Guild');
const { isAdminOrHigher } = require('../../utils/permissions');
const { resolveRole } = require('../../utils/roleResolve');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

async function addRole(guildId, role, entries, label) {
  await Guild.findOneAndUpdate({ guildId }, { $pull: { gwyRoles: { roleId: role.id } } }, { upsert: true });
  await Guild.findOneAndUpdate({ guildId }, { $push: { gwyRoles: { roleId: role.id, entries, label } } }, { upsert: true });
}

const addedMsg = (role, entries, label, enabled) =>
  `${E.star}  <@&${role.id}> → **${entries}×** entries${label ? ` *(${label})*` : ''}\n` +
  `${E.info}  Members with this role get ${entries - 1} extra entr${entries - 1 === 1 ? 'y' : 'ies'} (highest role only — roles never stack).` +
  (enabled === false ? `\n${E.warn}  Bonus roles are currently **OFF** — turn them on with \`/setgwyroles toggle enabled:true\`.` : '');

module.exports = {
  cooldown: cfg.COOLDOWNS.CONFIG,
  data: new SlashCommandBuilder()
    .setName('setgwyroles')
    .setDescription('Manage bonus-entry roles for giveaways')
    .addSubcommand(s => s.setName('add')
      .setDescription('Add a bonus-entry role (pick a role OR paste its role ID)')
      .addRoleOption(o => o.setName('role').setDescription('Role to add'))
      .addStringOption(o => o.setName('role_id').setDescription('…or the role ID'))
      .addIntegerOption(o => o.setName('entries').setDescription('Total entries (default 2 = 1 bonus)').setMinValue(2).setMaxValue(10))
      .addStringOption(o => o.setName('label').setDescription('Display label (e.g. "Server Booster")')))
    .addSubcommand(s => s.setName('remove')
      .setDescription('Remove a bonus-entry role (pick a role OR paste its role ID)')
      .addRoleOption(o => o.setName('role').setDescription('Role to remove'))
      .addStringOption(o => o.setName('role_id').setDescription('…or the role ID')))
    .addSubcommand(s => s.setName('toggle')
      .setDescription('Turn bonus-entry roles ON or OFF for new giveaways')
      .addBooleanOption(o => o.setName('enabled').setDescription('true = use bonus roles, false = everyone gets 1 entry').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List bonus-entry roles and whether they are enabled')),

  async execute(interaction) {
    if (!await isAdminOrHigher(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.noPermission('Administrator')], flags: MessageFlags.Ephemeral });

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'add' || sub === 'remove') {
      const role = interaction.options.getRole('role')
        ?? await resolveRole(interaction.guild, interaction.options.getString('role_id'));
      if (!role) return interaction.reply({ embeds: [Embed.error('Role Not Found', 'Pick a `role` or paste a valid `role_id` from this server.')], flags: MessageFlags.Ephemeral });

      if (sub === 'add') {
        const entries = interaction.options.getInteger('entries') ?? 2;
        const label   = interaction.options.getString('label') ?? null;
        await addRole(guildId, role, entries, label);
        const g = await Guild.findOne({ guildId }, 'gwyBonusEnabled').lean();
        return tempReply(interaction, { embeds: [Embed.success('Bonus Role Added', addedMsg(role, entries, label, g?.gwyBonusEnabled))] });
      }

      const res = await Guild.findOneAndUpdate({ guildId }, { $pull: { gwyRoles: { roleId: role.id } } });
      if (!res?.gwyRoles?.some(r => r.roleId === role.id))
        return interaction.reply({ embeds: [Embed.warn('Not Found', `<@&${role.id}> was not a bonus-entry role.`)], flags: MessageFlags.Ephemeral });
      return tempReply(interaction, { embeds: [Embed.success('Role Removed', `${E.delete}  <@&${role.id}> removed from bonus roles.`)] });
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await Guild.findOneAndUpdate({ guildId }, { gwyBonusEnabled: enabled }, { upsert: true });
      return tempReply(interaction, { embeds: [Embed.success(`Bonus Roles ${enabled ? 'ON' : 'OFF'}`,
        enabled ? `${E.star}  New giveaways will use bonus-entry roles.` : `${E.info}  New giveaways give everyone exactly 1 entry.`)] });
    }

    if (sub === 'list') {
      const g = await Guild.findOne({ guildId }, 'gwyRoles gwyBonusEnabled').lean();
      const roles = g?.gwyRoles ?? [];
      const on = g?.gwyBonusEnabled !== false;
      if (!roles.length) return interaction.reply({ embeds: [Embed.info('No Bonus Roles', `${E.info}  None configured.\n\nUse \`/setgwyroles add\` (role or role ID).`)] });
      const fields = roles.map(r => ({ name: `<@&${r.roleId}>`, value: `${E.star}  **${r.entries}×** entries${r.label ? `\n*(${r.label})*` : ''}`, inline: true }));
      return interaction.reply({ embeds: [Embed.info(`Bonus Entry Roles (${roles.length}) — ${on ? 'ON' : 'OFF'}`,
        `${E.star}  Status: **${on ? 'enabled' : 'disabled'}**. Only the highest role a member holds counts.`, fields)] });
    }
  },

  async executePrefix(message, args) {
    if (!await isAdminOrHigher(message.member, message.guildId))
      return message.reply({ embeds: [Embed.noPermission('Administrator')] });

    const sub = args[0]?.toLowerCase();
    const guildId = message.guildId;
    if (!['add', 'remove', 'toggle', 'list'].includes(sub))
      return message.reply({ embeds: [Embed.missingArgs('setgwyroles', '!setgwyroles <add|remove|toggle|list> [@role | roleID] [entries] [label]')] });

    if (sub === 'list') {
      const g = await Guild.findOne({ guildId }, 'gwyRoles gwyBonusEnabled').lean();
      const roles = g?.gwyRoles ?? [];
      if (!roles.length) return message.reply({ embeds: [Embed.info('No Bonus Roles', 'None configured.')] });
      const on = g?.gwyBonusEnabled !== false;
      return message.reply({ embeds: [Embed.info(`Bonus Entry Roles — ${on ? 'ON' : 'OFF'}`, '', roles.map(r => ({ name: `<@&${r.roleId}>`, value: `**${r.entries}×** entries`, inline: true })))] });
    }

    if (sub === 'toggle') {
      const v = args[1]?.toLowerCase();
      if (!['on', 'off', 'true', 'false'].includes(v))
        return message.reply({ embeds: [Embed.missingArgs('setgwyroles', '!setgwyroles toggle <on|off>')] });
      const enabled = v === 'on' || v === 'true';
      await Guild.findOneAndUpdate({ guildId }, { gwyBonusEnabled: enabled }, { upsert: true });
      return tempReply(message, { embeds: [Embed.success(`Bonus Roles ${enabled ? 'ON' : 'OFF'}`, enabled ? 'New giveaways will use bonus roles.' : 'New giveaways give everyone 1 entry.')] });
    }

    const role = await resolveRole(message.guild, args[1], message.mentions);
    if (!role) return message.reply({ embeds: [Embed.missingArgs('setgwyroles', `!setgwyroles ${sub} <@role | roleID> [entries] [label]`)] });

    if (sub === 'add') {
      const entries = Math.min(10, Math.max(2, parseInt(args[2]) || 2));
      const label   = args.slice(3).join(' ') || null;
      await addRole(guildId, role, entries, label);
      const g = await Guild.findOne({ guildId }, 'gwyBonusEnabled').lean();
      return tempReply(message, { embeds: [Embed.success('Bonus Role Added', addedMsg(role, entries, label, g?.gwyBonusEnabled))] });
    }

    await Guild.findOneAndUpdate({ guildId }, { $pull: { gwyRoles: { roleId: role.id } } });
    return tempReply(message, { embeds: [Embed.success('Role Removed', `${E.delete}  <@&${role.id}> removed.`)] });
  },
};
