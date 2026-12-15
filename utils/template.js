'use strict';
/** Fill {user} {username} {tag} {server} {membercount} placeholders. */
function fill(text, member) {
  return String(text)
    .replace(/\{user\}/gi, `<@${member.id}>`)
    .replace(/\{username\}/gi, member.user.username)
    .replace(/\{tag\}/gi, member.user.tag)
    .replace(/\{server\}/gi, member.guild.name)
    .replace(/\{membercount\}/gi, String(member.guild.memberCount));
}
module.exports = { fill };
