'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const E      = require('../config/config').EMOJIS;
module.exports = {
  name: 'guildBanAdd',
  async execute(client, ban) {
    if (!ban.guild) return;
    await modLog.sendLog(ban.guild, Embed.log('Member Banned', E.ban, [ { name: 'User', value: `${ban.user.tag}`, inline: true }, { name: 'ID', value: `${ban.user.id}`, inline: true }, { name: 'Reason', value: ban.reason || 'None', inline: false } ]), 'memberBan');
  },
};
