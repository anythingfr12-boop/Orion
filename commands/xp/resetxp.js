// commands/xp/resetxp.js
'use strict';
const { SlashCommandBuilder, MessageFlags, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const User   = require('../../models/User');
const { isXpManagerOrAdmin } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.XP,
  aliases: ['xpreset', 'clearxp'],

  data: new SlashCommandBuilder()
    .setName('resetxp')
    .setDescription(`Reset all XP and level for a member`)
    .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true)),

  async execute(interaction, client) {
    if (!await isXpManagerOrAdmin(interaction.member, interaction.guildId))
      return interaction.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user');
    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'That member is not in this server.')], flags: MessageFlags.Ephemeral });
    if (target.user.bot) return interaction.reply({ embeds: [Embed.error('Invalid', "Bots have no XP.")], flags: MessageFlags.Ephemeral });

    const userData = await User.findOne({ userId: target.id, guildId: interaction.guildId }).lean();
    if (!userData?.xp)
      return interaction.reply({ embeds: [Embed.info('No XP', `${E.info}  ${target} has no XP to reset.`)], flags: MessageFlags.Ephemeral });

    const confirmBtn = new ButtonBuilder().setCustomId(`confirm:resetxp:${target.id}:${interaction.id}`).setLabel('Reset XP').setStyle(ButtonStyle.Danger).setEmoji(E.delete);
    const cancelBtn  = new ButtonBuilder().setCustomId(`cancel:resetxp:${target.id}:${interaction.id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary);
    const row = new ActionRowBuilder().addComponents(confirmBtn, cancelBtn);

    await interaction.reply({
      embeds: [Embed.warn('Confirm XP Reset',
        `${E.warn}  Reset **all XP** (currently **${userData.xp.toLocaleString()} XP**) for ${target}?\n${E.info}  This cannot be undone.`)],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });

    if (!client.pendingConfirms) client.pendingConfirms = new Map();
    client.pendingConfirms.set(`confirm:resetxp:${target.id}:${interaction.id}`, async (btnInt, confirmed) => {
      if (btnInt.user.id !== interaction.user.id)
        return btnInt.reply({ embeds: [Embed.error('Not Yours', 'Only the command invoker can confirm.')], flags: MessageFlags.Ephemeral });
      if (!confirmed)
        return btnInt.update({ embeds: [Embed.info('Cancelled', 'XP reset was cancelled.')], components: [] });

      await User.updateOne(
        { userId: target.id, guildId: interaction.guildId },
        { $set: { xp: 0, level: 0, weeklyXp: 0, dailyXp: 0 } },
      );
      return btnInt.update({ embeds: [Embed.success('XP Reset', `${E.xp}  All XP for ${target} has been reset to **0**.`)], components: [] });
    });

    setTimeout(() => {
      client.pendingConfirms?.delete(`confirm:resetxp:${target.id}:${interaction.id}`);
    }, 30_000);
  },

  async executePrefix(message, args) {
    if (!await isXpManagerOrAdmin(message.member, message.guildId))
      return message.reply({ embeds: [Embed.error('No Permission', `${E.error}  You need the **XP Manager** role, **Mod** role, or **Administrator**.`)] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`resetxp <@user>\``)] });
    if (target.user.bot) return message.reply({ embeds: [Embed.error('Invalid', "Bots have no XP.")] });

    const userData = await User.findOne({ userId: target.id, guildId: message.guildId }).lean();
    if (!userData?.xp)
      return message.reply({ embeds: [Embed.info('No XP', `${E.info}  ${target} has no XP to reset.`)] });

    await User.updateOne(
      { userId: target.id, guildId: message.guildId },
      { $set: { xp: 0, level: 0, weeklyXp: 0, dailyXp: 0 } },
    );
    return message.reply({ embeds: [Embed.success('XP Reset', `${E.xp}  All XP for ${target} has been reset to **0**.`)] });
  },
};
