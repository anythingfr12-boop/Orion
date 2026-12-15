// ─────────────────────────────────────────────────────────────────────────────
//   utils/commandGate.js — central gate run BEFORE every command (slash+prefix)
//     1. module on/off            4. delegated action permission (ACTIONS)
//     2. per-command enable/deny  5. role hierarchy + protected roles
//     3. per-command role/channel 6. "require reason"
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const { MessageFlags, PermissionsBitField } = require('discord.js');
const { ACTIONS }      = require('../config/actions');
const { FOLDER_MODULE, MODULES } = require('../config/modules');
const { can, checkHierarchy }    = require('./permissions');
const { getConfig }    = require('./guildConfig');
const Embed = require('./embedBuilder');

async function evaluate({ member, command, channelId, resolveTarget, reasonProvided }) {
  const name  = command.data.name;
  const guild = member.guild;
  const conf  = await getConfig(guild.id);
  const hasAny = ids => ids?.length && member.roles.cache.some(r => ids.includes(r.id));

  const bypass = member.id === guild.ownerId
    || member.permissions.has(PermissionsBitField.Flags.Administrator)
    || hasAny(conf.managerRoleIds);

  // 1. module toggle
  const modKey = FOLDER_MODULE[command.category];
  if (modKey && conf.modules[modKey] === false)
    return { title: 'Module Disabled', text: `The **${MODULES[modKey].name}** module is turned off on this server.` };

  // 2/3. per-command settings from the dashboard
  const cs = conf.commandSettings?.[name];
  if (cs) {
    if (cs.enabled === false) return { title: 'Command Disabled', text: `\`${name}\` is disabled on this server.` };
    if (!bypass) {
      if (hasAny(cs.deniedRoleIds))            return { title: 'Not Allowed', text: 'Your role is not allowed to use this command.' };
      if (!ACTIONS[name] && cs.allowedRoleIds?.length && !hasAny(cs.allowedRoleIds))
        return { title: 'Not Allowed', text: 'You do not have a role that can use this command.' };
      if (cs.deniedChannelIds?.includes(channelId))                              return { title: 'Wrong Channel', text: 'This command cannot be used in this channel.' };
      if (cs.allowedChannelIds?.length && !cs.allowedChannelIds.includes(channelId)) return { title: 'Wrong Channel', text: 'This command cannot be used in this channel.' };
    }
  }

  // 4–6. moderation actions
  const def = ACTIONS[name];
  if (!def) return null;

  if (!(await can(member, name)))
    return { title: 'No Permission', text: `You are not allowed to use \`${name}\`. Ask an admin to grant your role this action.` };

  if (def.target) {
    const targets = [].concat(await resolveTarget().catch(() => null) ?? []);
    for (const target of targets) {
      const res = checkHierarchy(member, target);
      if (!res.ok) return { title: 'Role Hierarchy', text: res.reason };
      if (target.id !== guild.ownerId && conf.moderation.protectedRoleIds?.length &&
          target.roles.cache.some(r => conf.moderation.protectedRoleIds.includes(r.id)) && member.id !== guild.ownerId)
        return { title: 'Protected Role', text: 'That member has a protected role and cannot be moderated.' };
    }
    if (conf.moderation.requireReason && reasonProvided === false)
      return { title: 'Reason Required', text: 'This server requires a reason for moderation actions.' };
  }
  return null;
}

async function gateSlash(interaction, command) {
  const denial = await evaluate({
    member: interaction.member, command, channelId: interaction.channelId,
    resolveTarget: async () => interaction.options.getMember('user'),
    reasonProvided: interaction.options.data.some(o => o.name === 'reason') ? !!interaction.options.getString('reason')?.trim() : true,
  });
  if (!denial) return true;
  await interaction.reply({ embeds: [Embed.error(denial.title, denial.text)], flags: MessageFlags.Ephemeral }).catch(() => {});
  return false;
}

async function gatePrefix(message, command, args) {
  const denial = await evaluate({
    member: message.member, command, channelId: message.channelId,
    // Every mentioned member AND every user-ID argument is checked, so no argument order can dodge the hierarchy check
    resolveTarget: async () => {
      const found = new Map([...message.mentions.members.values()].map(m => [m.id, m]));
      for (const id of args.filter(a => /^\d{17,20}$/.test(a)).slice(0, 5)) {
        if (found.has(id)) continue;
        const m = await message.guild.members.fetch(id).catch(() => null);
        if (m) found.set(id, m);
      }
      return [...found.values()];
    },
    reasonProvided: true,       // prefix reasons are free-form; enforced for slash only
  });
  if (!denial) return true;
  await message.reply({ embeds: [Embed.error(denial.title, denial.text)] }).catch(() => {});
  return false;
}

module.exports = { gateSlash, gatePrefix };
