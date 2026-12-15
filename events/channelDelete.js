'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const E      = require('../config/config').EMOJIS;
module.exports = {
  name: 'channelDelete',
  async execute(client, channel) {
    if (!channel.guild) return;
    await modLog.sendLog(channel.guild, Embed.log('Channel Deleted', E.info, [ { name: 'Channel', value: `#${channel.name}`, inline: true }, { name: 'ID', value: `${channel.id}`, inline: true } ]), 'channelDelete');
  },
};
