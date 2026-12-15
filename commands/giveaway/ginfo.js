// commands/giveaway/ginfo.js  —  Detailed giveaway info
'use strict';
const { SlashCommandBuilder } = require('discord.js');
const Embed    = require('../../utils/embedBuilder');
const Giveaway = require('../../models/Giveaway');
const { uniqueCount } = require('../../utils/giveawayHelper');
const cfg = require('../../config/config');
const E   = cfg.EMOJIS;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ginfo')
    .setDescription('Show detailed info about a giveaway')
    .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)),
  aliases: ['gwinfo'],

  async execute(interaction) {
    const msgId = interaction.options.getString('message_id');
    const gwy   = await Giveaway.findOne({ guildId: interaction.guildId, messageId: msgId }).lean();
    if (!gwy) return interaction.reply({ embeds: [Embed.error('Not Found', 'No giveaway with that message ID.')] });

    const uniq     = uniqueCount(gwy.entries);
    const total    = gwy.entries.length;
    const status   = gwy.ended ? `${E.elig_pass} Ended` : gwy.paused ? `${E.paused} Paused` : `${E.live} Live`;
    const winners  = gwy.winnerIds?.length ? gwy.winnerIds.map(id => `<@${id}>`).join(', ') : 'None yet';
    const bonusTxt = gwy.bonusRoles?.length ? gwy.bonusRoles.map(r => `<@&${r.roleId}>  →  **${r.entries}x**`).join('\n') : 'None';

    await interaction.reply({
      embeds: [Embed.info(`${gwy.prize}`,
        `${E.info}  **Status:** ${status}\n` +
        `${E.clock}  **Ends:** <t:${gwy.endsAt}:F> (<t:${gwy.endsAt}:R>)\n` +
        `${E.crown}  **Hosted by:** <@${gwy.hostedBy}>\n` +
        `${E.channel}  **Channel:** <#${gwy.channelId}>\n` +
        `${E.msg_id}  **Message ID:** \`${gwy.messageId}\``,
        [
          { name: `${E.trophy}  Winners set`,      value: `**${gwy.winners}**`,    inline: true },
          { name: `${E.members}  Participants`,     value: `**${uniq}**`,           inline: true },
          { name: `${E.sparkle}  Total Entries`,    value: `**${total}**`,          inline: true },
          { name: `${E.crown}  Winner(s)`,          value: winners,                 inline: false },
          { name: `${E.star}  Bonus Entry Roles`,   value: bonusTxt,               inline: false },
          ...(gwy.requiredRoleId  ? [{ name: `${E.shield}  Required Role`, value: `<@&${gwy.requiredRoleId}>`,  inline: true }] : []),
          ...(gwy.blacklistRoleId ? [{ name: `${E.error}  Excluded Role`,  value: `<@&${gwy.blacklistRoleId}>`, inline: true }] : []),
          ...(gwy.description     ? [{ name: `${E.note}  Description`,     value: gwy.description,               inline: false }] : []),
        ],
      )],
    });
  },

  async executePrefix(message, args) {
    const msgId = args[0];
    if (!msgId) return message.reply({ embeds: [Embed.missingArgs('ginfo', '!ginfo <message_id>')] });
    const gwy = await Giveaway.findOne({ guildId: message.guildId, messageId: msgId }).lean();
    if (!gwy) return message.reply({ embeds: [Embed.error('Not Found', '')] });
    const uniq   = uniqueCount(gwy.entries);
    const total  = gwy.entries.length;
    const status = gwy.ended ? 'Ended' : gwy.paused ? 'Paused' : 'Live';
    await message.reply({ embeds: [Embed.info(`${gwy.prize}`,
      `${E.info}  Status: **${status}**  •  ${E.members}  **${uniq}** participants  •  ${E.sparkle}  **${total}** entries\n${E.clock}  Ends <t:${gwy.endsAt}:F>\n${E.crown}  Hosted by <@${gwy.hostedBy}>`)] });
  },
};
