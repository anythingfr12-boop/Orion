// commands/utility/embedbuilder.js  —  Interactive Embed Builder
'use strict';
const {
  SlashCommandBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  EmbedBuilder, MessageFlags,
} = require('discord.js');
const Embed = require('../../utils/embedBuilder');
const cfg   = require('../../config/config');
const E     = cfg.EMOJIS;

// ── Session Management ────────────────────────────────────────────────────────
// Sessions are stored on the client object to survive hot-reloads.
// TTL: 15 minutes of inactivity.
const SESSION_TTL = 15 * 60 * 1000;

function getSessions(client) {
  if (!client.embedSessions) client.embedSessions = new Map();
  return client.embedSessions;
}

function createSession(client, userId, guildId, channelId) {
  const sessions = getSessions(client);
  const id = `${userId}_${guildId}_${Date.now()}`;
  const session = {
    id,
    userId,
    guildId,
    channelId,
    title: '',
    description: '',
    color: cfg.COLORS.DEFAULT,
    footer: '',
    author: '',
    authorIcon: '',
    thumbnail: '',
    image: '',
    fields: [],
    createdAt: Date.now(),
    _timer: null,
  };
  _resetTimer(sessions, session);
  sessions.set(id, session);
  return session;
}

function getSession(client, id) {
  return getSessions(client).get(id) ?? null;
}

function updateSession(client, id, patch) {
  const sessions = getSessions(client);
  const s = sessions.get(id);
  if (!s) return null;
  Object.assign(s, patch);
  _resetTimer(sessions, s);
  return s;
}

function deleteSession(client, id) {
  const sessions = getSessions(client);
  const s = sessions.get(id);
  if (s?._timer) clearTimeout(s._timer);
  sessions.delete(id);
}

function _resetTimer(sessions, session) {
  if (session._timer) clearTimeout(session._timer);
  session._timer = setTimeout(() => sessions.delete(session.id), SESSION_TTL);
}

// ── Embed Preview Builder ──────────────────────────────────────────────────────
function buildPreview(session) {
  const e = new EmbedBuilder().setColor(session.color || cfg.COLORS.DEFAULT);
  if (session.title)       e.setTitle(session.title.slice(0, 256));
  if (session.description) e.setDescription(session.description.slice(0, 4096));
  if (session.author) {
    const iconUrl = _safeUrl(session.authorIcon) ?? undefined;
    e.setAuthor({ name: session.author.slice(0, 256), iconURL: iconUrl });
  }
  if (session.footer)     e.setFooter({ text: session.footer.slice(0, 2048) });
  if (session.thumbnail)  { const u = _safeUrl(session.thumbnail); if (u) e.setThumbnail(u); }
  if (session.image)      { const u = _safeUrl(session.image);     if (u) e.setImage(u); }
  for (const f of session.fields.slice(0, 25)) {
    try { e.addFields({ name: f.name.slice(0, 256) || '\u200b', value: f.value.slice(0, 1024) || '\u200b', inline: !!f.inline }); } catch (_) {}
  }

  // Discord requires at least one visible content field — add placeholder if empty
  const hasContent = session.title || session.description || session.author || session.footer || session.fields.length;
  if (!hasContent) e.setDescription('*Your embed preview will appear here — use the buttons below to build it.*');

  e.setTimestamp();
  return e;
}

// Validates image/gif URLs — same pattern as embedBuilder.js
const IMAGE_CDNS = ['media.tenor.com','media1.tenor.com','media2.tenor.com','media.giphy.com','i.imgur.com','cdn.discordapp.com','media.discordapp.net','i.giphy.com'];
const IMAGE_EXTS = /\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i;
function _safeUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (IMAGE_EXTS.test(u.pathname)) return url;
    if (IMAGE_CDNS.some(cdn => u.hostname === cdn || u.hostname.endsWith('.' + cdn))) return url;
    return null;
  } catch { return null; }
}

// Parse hex colour string → number (or null if invalid)
function parseHex(str) {
  if (!str) return null;
  const clean = str.trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
  return parseInt(clean, 16);
}

// ── UI Components ─────────────────────────────────────────────────────────────
function buildInfoEmbed(session) {
  const channelMention = `<#${session.channelId}>`;
  const fieldCount = session.fields.length;
  const colorHex   = `#${(session.color || cfg.COLORS.DEFAULT).toString(16).padStart(6, '0').toUpperCase()}`;

  return Embed.raw(cfg.COLORS.INFO)
    .setTitle(`${E.config}  Embed Builder  —  ${cfg.BOT_NAME}`)
    .setDescription(
      `${E.info}  Use the buttons below to build your embed step by step.\n` +
      `${E.sparkle}  Server emojis like \`<a:name:ID>\` or \`<:name:ID>\` work anywhere.\n` +
      `${E.fire}  When you're happy, press **${E.eb_send} Send** to post it in ${channelMention}.\n\u200b`,
    )
    .addFields(
      { name: `${E.pencil}  Title`,        value: session.title       ? `\`${session.title.slice(0, 50)}\``       : '*(not set)*', inline: true  },
      { name: `${E.info}  Color`,          value: colorHex,                                                                         inline: true  },
      { name: `${E.channel}  Target`,      value: channelMention,                                                                   inline: true  },
      { name: `${E.star}  Fields`,         value: `**${fieldCount}** / 25`,                                                         inline: true  },
      { name: `${E.avatar}  Thumbnail`,    value: session.thumbnail   ? `${E.yes} Set`                              : '*(not set)*', inline: true  },
      { name: `${E.link}  Image`,          value: session.image       ? `${E.yes} Set`                              : '*(not set)*', inline: true  },
      { name: `${E.user}  Author`,         value: session.author      ? `\`${session.author.slice(0, 40)}\``      : '*(not set)*', inline: true  },
      { name: `${E.log}  Footer`,          value: session.footer      ? `\`${session.footer.slice(0, 40)}\``      : '*(not set)*', inline: true  },
      { name: `${E.clock}  Session TTL`,   value: '15 min inactivity',                                                              inline: true  },
    )
    .setFooter({ text: `${cfg.BOT_NAME}  •  Session: ${session.id.split('_').pop()}` })
    .setTimestamp();
}

function buildButtons(sessionId) {
  const btn = (id, label, style, emoji) => {
    const b = new ButtonBuilder().setCustomId(`eb:${id}:${sessionId}`).setLabel(label).setStyle(style);
    if (emoji) b.setEmoji(emoji);
    return b;
  };

  const row1 = new ActionRowBuilder().addComponents(
    btn('title',       'Title',         ButtonStyle.Secondary, E.edit),
    btn('description', 'Description',   ButtonStyle.Secondary, E.note),
    btn('color',       'Color',         ButtonStyle.Secondary, E.palette),
    btn('author',      'Author',        ButtonStyle.Secondary, E.avatar),
    btn('footer',      'Footer',        ButtonStyle.Secondary, E.eb_footer),
  );
  const row2 = new ActionRowBuilder().addComponents(
    btn('addfield',    'Add Field',     ButtonStyle.Secondary, E.eb_add),
    btn('clearfields', 'Clear Fields',  ButtonStyle.Danger,    E.delete),
    btn('thumbnail',   'Thumbnail',     ButtonStyle.Secondary, E.eb_thumb),
    btn('image',       'Image / GIF',   ButtonStyle.Secondary, E.eb_image),
    btn('send',        'Send',          ButtonStyle.Success,   E.eb_send),
  );
  const row3 = new ActionRowBuilder().addComponents(
    btn('cancel', 'Cancel / Discard', ButtonStyle.Danger, E.error),
  );
  return [row1, row2, row3];
}

// ── Modal Definitions ─────────────────────────────────────────────────────────
function titleModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:title:${sessionId}`)
    .setTitle('Set Embed Title')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('title').setLabel('Title (max 256 characters)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256).setPlaceholder('Your embed title here...'),
    ));
}

function descriptionModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:description:${sessionId}`)
    .setTitle('Set Embed Description')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('description').setLabel('Description (max 4096 characters)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4000).setPlaceholder('Supports **bold**, *italic*, server emojis <a:name:ID>...'),
    ));
}

function colorModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:color:${sessionId}`)
    .setTitle('Set Embed Color')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('color').setLabel('Hex Color (e.g. #FF6B6B or 5865F2)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(7).setPlaceholder('#5865F2'),
    ));
}

function authorModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:author:${sessionId}`)
    .setTitle('Set Embed Author')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('author').setLabel('Author Name').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256).setPlaceholder('Author name (leave blank to remove)'),
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('authorIcon').setLabel('Author Icon URL (optional, direct image link)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500).setPlaceholder('https://...'),
      ),
    );
}

function footerModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:footer:${sessionId}`)
    .setTitle('Set Embed Footer')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('footer').setLabel('Footer text (leave blank to remove)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(2048).setPlaceholder('Footer text...'),
    ));
}

function thumbnailModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:thumbnail:${sessionId}`)
    .setTitle('Set Thumbnail Image')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('thumbnail').setLabel('Thumbnail URL (direct image/GIF link)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500).setPlaceholder('https://... (leave blank to remove)'),
    ));
}

function imageModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:image:${sessionId}`)
    .setTitle('Set Embed Image / GIF')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('image').setLabel('Image / GIF URL (direct link)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500).setPlaceholder('https://... (leave blank to remove)'),
    ));
}

function fieldModal(sessionId) {
  return new ModalBuilder()
    .setCustomId(`eb_modal:addfield:${sessionId}`)
    .setTitle('Add Embed Field')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('name').setLabel('Field Name').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(256).setPlaceholder('Field title / name'),
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('value').setLabel('Field Value').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1024).setPlaceholder('Field content. Supports emojis, bold, etc.'),
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('inline').setLabel('Inline? (yes / no)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(3).setPlaceholder('yes'),
      ),
    );
}

// ── Reply helper ──────────────────────────────────────────────────────────────
async function refreshBuilder(interaction, session, update = false) {
  const infoEmbed    = buildInfoEmbed(session);
  const previewEmbed = buildPreview(session);
  const components   = buildButtons(session.id);

  const payload = { embeds: [infoEmbed, previewEmbed], components };

  if (update) {
    if (interaction.replied || interaction.deferred) {
      await interaction.editReply(payload);
    } else {
      await interaction.update(payload);
    }
  } else {
    await interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
  }
}

// ── Main export ───────────────────────────────────────────────────────────────
module.exports = {
  cooldown: 10_000,
  aliases: ['eb', 'embed', 'buildEmbed'],
  slashOnly: false,

  data: new SlashCommandBuilder()
    .setName('embedbuilder')
    .setDescription(`Interactive step-by-step embed builder`)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to send the finished embed').setRequired(true)),

  // ── Slash ──────────────────────────────────────────────────────────────────
  async execute(interaction, client) {
    const channel = interaction.options.getChannel('channel');
    if (!channel?.isTextBased())
      return interaction.reply({ embeds: [Embed.error('Invalid Channel', `${E.error}  Please select a text channel.`)], flags: MessageFlags.Ephemeral });

    const session = createSession(client, interaction.user.id, interaction.guildId, channel.id);
    await refreshBuilder(interaction, session, false);
  },

  // ── Prefix ─────────────────────────────────────────────────────────────────
  async executePrefix(message, args, client) {
    const channel = message.mentions.channels.first() ??
      (args[0] ? message.guild.channels.cache.get(args[0]) : null) ??
      message.channel;

    if (!channel?.isTextBased())
      return message.reply({ embeds: [Embed.error('Invalid Channel', `${E.error}  Mention a text channel or omit to use the current channel.\nUsage: \`embedbuilder #channel\``)] });

    const session = createSession(client, message.author.id, message.guildId, channel.id);

    const infoEmbed    = buildInfoEmbed(session);
    const previewEmbed = buildPreview(session);
    const components   = buildButtons(session.id);

    await message.reply({ embeds: [infoEmbed, previewEmbed], components });
  },

  // ── Button Handler ─────────────────────────────────────────────────────────
  async handleButton(interaction, args, client) {
    const action    = args[0];
    const sessionId = args[1];
    const session   = getSession(client, sessionId);

    if (!session) {
      return interaction.reply({
        embeds: [Embed.error('Session Expired', `${E.error}  This builder session has expired.\nStart a new one with \`/embedbuilder\`.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (session.userId !== interaction.user.id) {
      return interaction.reply({
        embeds: [Embed.error('Not Yours', `${E.error}  Only the person who started this builder can use these buttons.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ── Actions that open a modal ──────────────────────────────────────────
    const modalMap = {
      title:       titleModal,
      description: descriptionModal,
      color:       colorModal,
      author:      authorModal,
      footer:      footerModal,
      thumbnail:   thumbnailModal,
      image:       imageModal,
      addfield:    fieldModal,
    };

    if (modalMap[action]) {
      return interaction.showModal(modalMap[action](sessionId));
    }

    // ── Clear fields ──────────────────────────────────────────────────────
    if (action === 'clearfields') {
      updateSession(client, sessionId, { fields: [] });
      const updated = getSession(client, sessionId);
      return refreshBuilder(interaction, updated, true);
    }

    // ── Send ──────────────────────────────────────────────────────────────
    if (action === 'send') {
      const channel = interaction.guild.channels.cache.get(session.channelId);
      if (!channel?.isTextBased()) {
        return interaction.reply({
          embeds: [Embed.error('Channel Not Found', `${E.error}  The target channel no longer exists. Start a new builder.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const finalEmbed = buildPreview(session);

      // Validate embed has at least some content
      const hasContent = session.title || session.description || session.fields.length || session.author;
      if (!hasContent) {
        return interaction.reply({
          embeds: [Embed.warn('Empty Embed', `${E.warn}  Your embed has no content. Add at least a **title**, **description**, or a **field** before sending.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        await channel.send({ embeds: [finalEmbed] });
        deleteSession(client, sessionId);
        await interaction.update({
          embeds: [Embed.success('Embed Sent!', `${E.success}  Your embed was sent to <#${channel.id}>.\n${E.sparkle}  The builder session has been closed.`)],
          components: [],
        });
      } catch (err) {
        return interaction.reply({
          embeds: [Embed.error('Send Failed', `${E.error}  Could not send embed: \`${err.message}\`\n${E.info}  Make sure I have permission to send messages in that channel.`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    // ── Cancel ────────────────────────────────────────────────────────────
    if (action === 'cancel') {
      deleteSession(client, sessionId);
      return interaction.update({
        embeds: [Embed.info('Builder Cancelled', `${E.info}  The embed builder session has been discarded.`)],
        components: [],
      });
    }
  },

  // ── Modal Handler ──────────────────────────────────────────────────────────
  async handleModal(interaction, args, client) {
    const field     = args[0];
    const sessionId = args[1];
    const session   = getSession(client, sessionId);

    if (!session) {
      return interaction.reply({
        embeds: [Embed.error('Session Expired', `${E.error}  This builder session has expired.\nStart a new one with \`/embedbuilder\`.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (session.userId !== interaction.user.id) {
      return interaction.reply({
        embeds: [Embed.error('Not Yours', `${E.error}  Only the person who started this builder can submit.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    const getValue = (id) => interaction.fields.getTextInputValue(id)?.trim() ?? '';

    switch (field) {
      case 'title':
        updateSession(client, sessionId, { title: getValue('title') });
        break;

      case 'description':
        updateSession(client, sessionId, { description: getValue('description') });
        break;

      case 'color': {
        const raw = getValue('color');
        const parsed = parseHex(raw);
        if (!parsed && raw) {
          return interaction.reply({
            embeds: [Embed.warn('Invalid Color', `${E.warn}  \`${raw}\` is not a valid hex color.\nExamples: \`#FF6B6B\`, \`5865F2\`, \`#FFFFFF\``)],
            flags: MessageFlags.Ephemeral,
          });
        }
        updateSession(client, sessionId, { color: parsed ?? cfg.COLORS.DEFAULT });
        break;
      }

      case 'author': {
        const authorName = getValue('author');
        const authorIcon = getValue('authorIcon');
        updateSession(client, sessionId, { author: authorName, authorIcon });
        break;
      }

      case 'footer':
        updateSession(client, sessionId, { footer: getValue('footer') });
        break;

      case 'thumbnail': {
        const raw = getValue('thumbnail');
        if (raw && !_safeUrl(raw)) {
          return interaction.reply({
            embeds: [Embed.warn('Invalid URL', `${E.warn}  \`${raw.slice(0, 100)}\` is not a valid image/GIF URL.\nUse a direct link ending in \`.gif\`, \`.png\`, or \`.jpg\`.`)],
            flags: MessageFlags.Ephemeral,
          });
        }
        updateSession(client, sessionId, { thumbnail: raw });
        break;
      }

      case 'image': {
        const raw = getValue('image');
        if (raw && !_safeUrl(raw)) {
          return interaction.reply({
            embeds: [Embed.warn('Invalid URL', `${E.warn}  \`${raw.slice(0, 100)}\` is not a valid image/GIF URL.\nUse a direct link ending in \`.gif\`, \`.png\`, or \`.jpg\`.`)],
            flags: MessageFlags.Ephemeral,
          });
        }
        updateSession(client, sessionId, { image: raw });
        break;
      }

      case 'addfield': {
        const name   = getValue('name');
        const value  = getValue('value');
        const inline = getValue('inline').toLowerCase().startsWith('y');
        const s = getSession(client, sessionId);
        if (s.fields.length >= 25) {
          return interaction.reply({
            embeds: [Embed.warn('Field Limit', `${E.warn}  Embeds can have a maximum of **25 fields**. Use **Clear Fields** to start over.`)],
            flags: MessageFlags.Ephemeral,
          });
        }
        updateSession(client, sessionId, { fields: [...s.fields, { name, value, inline }] });
        break;
      }

      default:
        return;
    }

    const updated = getSession(client, sessionId);

    await interaction.deferUpdate().catch(() => {});
    await interaction.editReply({
      embeds: [buildInfoEmbed(updated), buildPreview(updated)],
      components: buildButtons(sessionId),
    }).catch(() => {});
  },
};
