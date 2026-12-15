// ─────────────────────────────────────────────────────────────────────────────
//   utils/links.js — invite / support / dashboard links used by /help, /invite …
// ─────────────────────────────────────────────────────────────────────────────
'use strict';
const { PermissionsBitField } = require('discord.js');

// Least-privilege set for every feature (instead of Administrator)
const INVITE_PERMS = [
  'ViewChannel', 'SendMessages', 'SendMessagesInThreads', 'EmbedLinks', 'AttachFiles', 'ReadMessageHistory', 'AddReactions', 'UseExternalEmojis',
  'ManageMessages', 'ManageChannels', 'ManageRoles', 'ManageNicknames', 'KickMembers', 'BanMembers', 'ModerateMembers', 'MoveMembers', 'ViewAuditLog',
];

function inviteUrl(clientId = process.env.CLIENT_ID) {
  if (!clientId) return null;
  const perms = PermissionsBitField.resolve(INVITE_PERMS).toString();
  return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=${perms}&scope=bot%20applications.commands`;
}
const clean = u => (u && /^https?:\/\//i.test(u) ? u.replace(/\/+$/, '') : null);
const dashboardUrl = () => clean(process.env.DASHBOARD_URL);
const supportUrl   = () => clean(process.env.SUPPORT_SERVER_URL);
const privacyUrl   = () => clean(process.env.PRIVACY_URL) || (dashboardUrl() ? `${dashboardUrl()}/privacy` : null);
const termsUrl     = () => clean(process.env.TERMS_URL)   || (dashboardUrl() ? `${dashboardUrl()}/terms`   : null);

module.exports = { inviteUrl, dashboardUrl, supportUrl, privacyUrl, termsUrl, INVITE_PERMS };
