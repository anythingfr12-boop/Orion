// commands/moderation/hide.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed  = require('../../utils/embedBuilder');
const modLog = require('../../utils/modLog');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;
const ms  = require('ms');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('hide')
    .setDescription(`Hide a channel from everyone`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to hide (default: current)').setRequired(false))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
    .addStringOption(o => o.setName('duration').setDescription('Auto-unhide after e.g. 10m, 1h').setRequired(false)),

  async execute(interaction) {
    const isMod = await can(interaction.member, 'hide');
    if (!isMod) return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')], flags: MessageFlags.Ephemeral });

    const channel  = interaction.options.getChannel('channel') ?? interaction.channel;
    const reason   = interaction.options.getString('reason')   ?? 'No reason provided';
    const durStr   = interaction.options.getString('duration');
    const durMs    = durStr ? ms(durStr) : null;

    await channel.permissionOverwrites.edit(
      interaction.guild.roles.everyone,
      { ViewChannel: false },
      { reason: `${interaction.user.tag}: ${reason}` },
    );

    const extra = durStr ? `\n${E.clock}  Auto-unhide in **${durStr}**` : '';
    await interaction.reply({
      embeds: [Embed.success('Channel Hidden',
        `${E.hide}  <#${channel.id}> is now hidden from @everyone.\n${E.info}  ${reason}${extra}`)],
    });

    await modLog.sendLog(interaction.guild, Embed.log('Channel Hidden', E.hide, [
      { name: `${E.hide}  Channel`,   value: `<#${channel.id}>`,    inline: true },
      { name: `${E.shield}  By`,       value: `<@${interaction.user.id}>`, inline: true },
      { name: `${E.info}  Reason`,     value: reason,               inline: false },
      ...(durStr ? [{ name: `${E.clock}  Duration`, value: durStr, inline: true }] : []),
    ]));

    if (durMs) {
      setTimeout(async () => {
        await channel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          { ViewChannel: null },
          { reason: 'Auto-unhide: duration expired' },
        ).catch(() => {});
        await channel.send({ embeds: [Embed.success('Channel Visible', `${E.unhide}  This channel has been automatically unhidden.`)] }).catch(() => {});
      }, durMs);
    }
  },

  async executePrefix(message, args) {
    const isMod = await can(message.member, 'hide');
    if (!isMod) return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role.')] });
    const channel = message.mentions.channels.first() ?? message.channel;
    const reason  = args.slice(1).join(' ') || 'No reason';
    await channel.permissionOverwrites.edit(message.guild.roles.everyone, { ViewChannel: false });
    await message.reply({ embeds: [Embed.success('Channel Hidden', `${E.hide}  <#${channel.id}> hidden.`)] });
    await modLog.sendLog(message.guild, Embed.log('Channel Hidden', E.hide, [
      { name: 'Channel', value: `<#${channel.id}>`, inline: true },
      { name: 'By', value: `<@${message.author.id}>`, inline: true },
    ]));
  },
};
