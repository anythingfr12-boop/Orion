'use strict';
const Embed  = require('../utils/embedBuilder');
const modLog = require('../utils/modLog');
const E      = require('../config/config').EMOJIS;
module.exports = {
  name: 'roleCreate',
  async execute(client, role) {
    if (!role.guild) return;
    await modLog.sendLog(role.guild, Embed.log('Role Created', E.role, [ { name: 'Role', value: `<@&${role.id}> (${role.name})`, inline: true }, { name: 'ID', value: `${role.id}`, inline: true } ]), 'roleCreate');
  },
};
