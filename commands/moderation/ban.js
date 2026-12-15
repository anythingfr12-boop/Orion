// commands/moderation/ban.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, ButtonBuilder, ButtonStyle, ActionRowBuilder, MessageFlags } = require('discord.js');
const { sendModDM } = require('../../utils/modDm');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases:  ['b'],
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription(`Ban a member from the server`)
    .addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for ban').setRequired(true))
    .addIntegerOption(o => o.setName('days').setDescription('Delete message history (days, 0–7)').setMinValue(0).setMaxValue(7)),

  async execute(interaction, client) {
    const isMod = await can(interaction.member, 'ban');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    const days   = interaction.options.getInteger('days') ?? 0;

    if (!target)          return interaction.reply({ embeds: [Embed.error('Not Found', 'That user is not in this server.')], flags: MessageFlags.Ephemeral });
    if (!target.bannable) return interaction.reply({ embeds: [Embed.error('Cannot Ban', 'I cannot ban this user. Check my role hierarchy.')], flags: MessageFlags.Ephemeral });
    if (target.id === interaction.user.id) return interaction.reply({ embeds: [Embed.error('Invalid', 'You cannot ban yourself.')], flags: MessageFlags.Ephemeral });

    const confirmBtn = new ButtonBuilder().setCustomId(`confirm:ban:${target.id}`).setLabel('Confirm Ban').setStyle(ButtonStyle.Danger).setEmoji(E.ban);
    const cancelBtn  = new ButtonBuilder().setCustomId(`cancel:ban:${target.id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary).setEmoji(E.error);
    const row = new ActionRowBuilder().addComponents(confirmBtn, cancelBtn);

    await interaction.reply({
      embeds: [Embed.warn('Confirm Ban',
        `${E.warn} Are you sure you want to ban **${target.user.tag}**?\n${E.info} Reason: ${reason}`)],
      components: [row],
    });

    if (!client.pendingConfirms) client.pendingConfirms = new Map();
    let timer;
    client.pendingConfirms.set(`confirm:ban:${target.id}`, async (btnInt, confirmed) => {
      if (btnInt.user.id !== interaction.user.id)
        return btnInt.reply({ embeds: [Embed.error('Not Yours', 'Only the command invoker can confirm.')], flags: MessageFlags.Ephemeral });
      clearTimeout(timer);
      if (!confirmed)
        return btnInt.update({ embeds: [Embed.info('Cancelled', 'Ban was cancelled.')], components: [] });

      await sendModDM(target, { embeds: [Embed.dmNotice('Ban', interaction.guild.name, interaction.user.tag, reason, E.ban)] }).catch(() => {});
      await target.ban({ reason: `${interaction.user.tag}: ${reason}`, deleteMessageSeconds: days * 86400 });
      await btnInt.update({ embeds: [Embed.success('Banned', `${E.ban} **${target.user.tag}** has been banned.\n${E.info} ${reason}`)], components: [] });
      await modLog.sendLog(interaction.guild, Embed.mod('Ban', target.user, interaction.user, reason,
        [{ name: `${E.clock} History Deleted`, value: `${days} day(s)`, inline: true }]));
    });

    timer = setTimeout(async () => {
      client.pendingConfirms?.delete(`confirm:ban:${target.id}`);
      await interaction.editReply({ embeds: [Embed.info('Timed Out', 'Ban confirmation expired.')], components: [] }).catch(() => {});
    }, 30_000);
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'ban');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });
    const target = message.mentions.members.first() || await message.guild.members.fetch(args[0]).catch(() => null);
    const reason = args.slice(1).join(' ') || 'No reason provided';
    if (!target)          return message.reply({ embeds: [Embed.error('Not Found', 'Mention a valid member.')] });
    if (!target.bannable) return message.reply({ embeds: [Embed.error('Cannot Ban', 'I cannot ban this user.')] });
    await sendModDM(target, { embeds: [Embed.dmNotice('Ban', message.guild.name, message.author.tag, reason, E.ban)] }).catch(() => {});
    await target.ban({ reason: `${message.author.tag}: ${reason}` });
    await message.reply({ embeds: [Embed.success('Banned', `${E.ban} **${target.user.tag}** has been banned.\n${E.info} ${reason}`)] });
    await modLog.sendLog(message.guild, Embed.mod('Ban', target.user, message.author, reason));
  },
};
