'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const E      = require('../config/config').EMOJIS;
module.exports = {
  name: 'guildBanRemove',
  async execute(client, ban) {
    if (!ban.guild) return;
    await modLog.sendLog(ban.guild, Embed.log('Member Unbanned', E.success, [ { name: 'User', value: `${ban.user.tag}`, inline: true }, { name: 'ID', value: `${ban.user.id}`, inline: true } ]), 'memberUnban');
  },
};
