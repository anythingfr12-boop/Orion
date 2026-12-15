// commands/moderation/clear.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  aliases: ['purge', 'prune'],
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription(`Bulk delete messages`)
    .addIntegerOption(o => o.setName('amount').setDescription('Messages to delete (1–100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption(o => o.setName('user').setDescription('Only delete from this user').setRequired(false)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'clear');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });
    const amount = interaction.options.getInteger('amount');
    const user   = interaction.options.getUser('user');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    let messages = await interaction.channel.messages.fetch({ limit: 100 });
    if (user) messages = messages.filter(m => m.author.id === user.id);
    const toDelete = [...messages.values()].slice(0, amount);
    const deleted  = await interaction.channel.bulkDelete(toDelete, true);
    await interaction.editReply({ embeds: [Embed.success('Cleared',
      `${E.delete} Deleted **${deleted.size}** message(s)${user ? ` from **${user.username}**` : ''}.`)] });
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'clear');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const amount = Math.min(parseInt(args[0]) || 10, 100);
    await message.delete().catch(() => {});
    const deleted = await message.channel.bulkDelete(amount, true);
    const m = await message.channel.send({ embeds: [Embed.success('Cleared', `${E.delete} Deleted **${deleted.size}** message(s).`)] });
    setTimeout(() => m.delete().catch(() => {}), 4000);
  },
};
