'use strict';
const { EventEmitter } = require('events');
// Tiny pub/sub: bot/dashboard changes -> open dashboard tabs (Server-Sent Events)
const bus = new EventEmitter(); bus.setMaxListeners(0);
const emitGuild = (guildId, evt) => bus.emit(`g:${guildId}`, evt);
const onGuild = (guildId, fn) => { bus.on(`g:${guildId}`, fn); return () => bus.off(`g:${guildId}`, fn); };
module.exports = { emitGuild, onGuild };
