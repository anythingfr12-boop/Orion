// commands/moderation/note.js
'use strict';
const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const Embed   = require('../../utils/embedBuilder');
const modLog  = require('../../utils/modLog');
const Warning = require('../../models/Warning');
const { can } = require('../../utils/permissions');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  cooldown: cfg.COOLDOWNS.MOD,
  aliases: ['addnote', 'staffnote'],

  data: new SlashCommandBuilder()
    .setName('note')
    .setDescription(`Add a staff note to a member's moderation record`)
    .addUserOption(o => o.setName('user').setDescription('Target member').setRequired(true))
    .addStringOption(o => o.setName('note').setDescription('Note content').setRequired(true)),

  async execute(interaction) {
    if (!await can(interaction.member, 'note'))
      return interaction.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')], flags: MessageFlags.Ephemeral });

    const target = interaction.options.getMember('user') ?? await interaction.guild.members.fetch(interaction.options.getUser('user').id).catch(() => null);
    const noteText = interaction.options.getString('note');

    if (!target) return interaction.reply({ embeds: [Embed.error('Not Found', 'Member not found in this server.')], flags: MessageFlags.Ephemeral });

    const count = await Warning.countDocuments({ guildId: interaction.guildId, userId: target.id });
    await Warning.create({
      guildId:    interaction.guildId,
      userId:     target.id,
      moderatorId: interaction.user.id,
      reason:     noteText,
      type:       'note',
    });

    await interaction.reply({
      embeds: [Embed.success('Note Added',
        `${E.pencil}  Note added to **${target.user.tag}**'s record.\n${E.info}  \`${noteText.slice(0, 100)}\`\n${E.star}  Total records: **${count + 1}**`,
      )],
    });

    await modLog.sendLog(interaction.guild, Embed.raw(cfg.COLORS.INFO)
      .setTitle(`${E.pencil}  Staff Note  —  ${target.user.tag}`)
      .addFields(
        { name: `${E.user}  Member`,     value: `<@${target.id}>\n\`${target.user.tag}\``,   inline: true },
        { name: `${E.mod}  Added by`,    value: `<@${interaction.user.id}>`,                  inline: true },
        { name: `${E.pencil}  Note`,     value: `\`\`\`${noteText.slice(0, 500)}\`\`\``,     inline: false },
      ).setTimestamp()
    );
  },

  async executePrefix(message, args) {
    if (!await can(message.member, 'note'))
      return message.reply({ embeds: [Embed.error('No Permission', 'You need the mod role or Administrator.')] });

    const target = message.mentions.members.first() ?? (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
    if (!target) return message.reply({ embeds: [Embed.warn('Missing Args', `${E.warn}  Usage: \`note <@user> <note text>\``)] });

    const noteText = args.slice(message.mentions.members.size ? 1 : 1).join(' ');
    if (!noteText) return message.reply({ embeds: [Embed.warn('Missing Note', `${E.warn}  Provide note text.`)] });

    await Warning.create({ guildId: message.guildId, userId: target.id, moderatorId: message.author.id, reason: noteText, type: 'note' });
    const count = await Warning.countDocuments({ guildId: message.guildId, userId: target.id });

    await message.reply({
      embeds: [Embed.success('Note Added', `${E.pencil}  Note added to **${target.user.tag}**.\n${E.info}  \`${noteText.slice(0, 100)}\`\n${E.star}  Total records: **${count}**`)],
    });
    await modLog.sendLog(message.guild, Embed.raw(cfg.COLORS.INFO)
      .setTitle(`${E.pencil}  Staff Note  —  ${target.user.tag}`)
      .addFields(
        { name: `${E.user}  Member`,  value: `<@${target.id}>`, inline: true },
        { name: `${E.mod}  Added by`, value: `<@${message.author.id}>`, inline: true },
        { name: `${E.pencil}  Note`,  value: `\`\`\`${noteText.slice(0, 500)}\`\`\``, inline: false },
      ).setTimestamp()
    );
  },
};
