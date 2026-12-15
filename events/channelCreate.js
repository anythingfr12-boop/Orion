'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const E      = require('../config/config').EMOJIS;
module.exports = {
  name: 'channelCreate',
  async execute(client, channel) {
    if (!channel.guild) return;
    await modLog.sendLog(channel.guild, Embed.log('Channel Created', E.info, [ { name: 'Channel', value: `<#${channel.id}> (${channel.name})`, inline: true }, { name: 'ID', value: `${channel.id}`, inline: true } ]), 'channelCreate');
  },
};
