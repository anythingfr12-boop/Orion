'use strict';
const { getConfig } = require('./guildConfig');
/** DM the punished member unless the server turned "DM on action" off in the dashboard. */
async function sendModDM(member, payload) {
  const cfg = await getConfig(member.guild.id);
  if (cfg.moderation.dmOnAction === false) return null;
  return member.send(payload);
}
module.exports = { sendModDM };
