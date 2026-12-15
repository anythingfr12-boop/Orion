// ─────────────────────────────────────────────────────────────────────────────
//   /deploy — BOT OWNER ONLY. Re-register slash commands without touching the server.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { collectFromClient, deploy } = require('../../utils/deploy');
const { isOwner, notOwnerMessage } = require('../../utils/owners');
const E = require('../../config/config').EMOJIS;

async function run(client, guildId, scope) {
  const cmds = collectFromClient(client);
  await deploy(cmds, { scope, guildId });
  return scope === 'guild'
    ? `${E.dash_ok} Deployed **${cmds.length}** slash commands to **this server** — available instantly.`
    : `${E.dash_ok} Deployed **${cmds.length}** slash commands **globally** — can take up to an hour to appear everywhere.`;
}

module.exports = {
  cooldown: 15,
  data: new SlashCommandBuilder().setName('deploy').setDescription('Owner only: re-register the slash commands').setContexts(0)
    .addStringOption(o => o.setName('scope').setDescription('Where to deploy').addChoices(
      { name: 'This server only (instant)', value: 'guild' }, { name: 'Global (up to 1 hour)', value: 'global' })),

  async execute(interaction, client) {
    if (!isOwner(interaction.user.id)) return interaction.reply({ content: notOwnerMessage(interaction.user.id), flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try { await interaction.editReply(await run(client ?? interaction.client, interaction.guildId, interaction.options.getString('scope') ?? 'guild')); }
    catch (e) { await interaction.editReply(`${E.dash_warning} Deploy failed: ${e.message}`); }
  },

  // !deploy [guild|global]
  async executePrefix(message, args, client) {
    if (!isOwner(message.author.id)) return;
    try { await message.reply(await run(client ?? message.client, message.guildId, args[0] === 'global' ? 'global' : 'guild')); }
    catch (e) { await message.reply(`${E.dash_warning} Deploy failed: ${e.message}`); }
  },
};
