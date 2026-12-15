'use strict';
// Bot owners = OWNER_IDS env (comma separated) + the Discord application owner / team members.
let appOwners = new Set();

async function loadAppOwners(client) {
  try {
    const app = await client.application.fetch();
    const o = app.owner;
    appOwners = new Set(o?.members ? [...o.members.keys()] : (o?.id ? [o.id] : []));
  } catch (err) { console.warn('[Owners] could not fetch the application owner:', err.message); }
}
function isOwner(userId) {
  const env = (process.env.OWNER_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  return env.includes(userId) || appOwners.has(userId);
}
function describeOwners() {
  const env = (process.env.OWNER_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  return { env, app: [...appOwners] };
}
const notOwnerMessage = userId =>
  `This command is for the **bot owner** only.\nYour user ID is \`${userId}\` — if you own this bot, put it in \`OWNER_IDS\` in your \`.env\` and restart.`;
module.exports = { loadAppOwners, isOwner, describeOwners, notOwnerMessage };
