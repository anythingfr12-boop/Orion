// events/interactionCreate.js
'use strict';

const { MessageFlags } = require('discord.js');
const cooldown = require('../utils/cooldown');
const Embed    = require('../utils/embedBuilder');
const logger   = require('../utils/logger');
const cfg      = require('../config/config');
const ms       = require('ms');
const { gateSlash } = require('../utils/commandGate');

module.exports = {
  name: 'interactionCreate',

  async execute(client, interaction) {
    // ── Slash commands ─────────────────────────────────────────────────────
    if (interaction.isChatInputCommand()) {
      const command = client.commands.get(interaction.commandName);
      if (!command) return;

      if (!(await gateSlash(interaction, command))) return;

      const cd        = command.cooldown ?? cfg.COOLDOWNS.DEFAULT;
      const remaining = cooldown.check(command.data.name, interaction.user.id);
      if (remaining > 0) {
        return interaction.reply({
          embeds: [Embed.warn('Slow Down!',
            `${cfg.EMOJIS.clock}  Wait **${ms(remaining, { long: true })}** before using \`/${command.data.name}\` again.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      cooldown.set(command.data.name, interaction.user.id, cd);

      try {
        logger.cmd(`/${command.data.name} — ${interaction.user.tag} [${interaction.guildId}]`);
        await command.execute(interaction, client);
      } catch (err) {
        cooldown.clear(command.data.name, interaction.user.id);
        logger.error(`Slash error: /${command.data.name}`, err);
        const errEmbed = Embed.error('Something Went Wrong',
          `An unexpected error occurred while running this command.\n\`\`\`${err.message}\`\`\``);
        try {
          if (interaction.replied || interaction.deferred)
            await interaction.followUp({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
          else
            await interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
        } catch (_) {}
      }
      return;
    }

    // ── Modal submissions ──────────────────────────────────────────────────
    if (interaction.isModalSubmit()) {
      const parts = interaction.customId.split(':');
      const type  = parts[0];

      try {
        // Embed builder modal
        if (type === 'eb_modal') {
          const ebCmd = client.commands.get('embedbuilder');
          if (ebCmd?.handleModal) return await ebCmd.handleModal(interaction, parts.slice(1), client);
        }
      } catch (err) {
        logger.error(`Modal error: ${interaction.customId}`, err);
        try {
          const reply = { embeds: [Embed.error('Error', `\`${err.message}\``)], flags: MessageFlags.Ephemeral };
          if (interaction.replied || interaction.deferred)
            await interaction.followUp(reply);
          else
            await interaction.reply(reply);
        } catch (_) {}
      }
      return;
    }

    // ── Autocomplete ───────────────────────────────────────────────────────
    if (interaction.isAutocomplete()) {
      const cmd = client.commands.get(interaction.commandName);
      if (cmd?.autocomplete) { try { await cmd.autocomplete(interaction, client); } catch (err) { logger.error('Autocomplete error', err); } }
      return;
    }

    // ── Select menus ───────────────────────────────────────────────────────
    if (interaction.isStringSelectMenu()) {
      const parts = interaction.customId.split(':');
      const type  = parts[0];

      try {
        if (type === 'ticket_select') {
          const ticketHandler = require('../commands/ticket/ticketHandler');
          return await ticketHandler.handleButton(interaction, 'ticket_open', [interaction.values[0]], client);
        }
        if (type === 'help') {
          const helpCmd = client.commands.get('help');
          if (helpCmd?.handleSelect) return await helpCmd.handleSelect(interaction, parts.slice(1));
        }
      } catch (err) {
        logger.error(`Select error: ${interaction.customId}`, err);
        try {
          const reply = { embeds: [Embed.error('Error', `\`${err.message}\``)], flags: MessageFlags.Ephemeral };
          if (interaction.replied || interaction.deferred)
            await interaction.followUp(reply);
          else
            await interaction.reply(reply);
        } catch (_) {}
      }
      return;
    }

    // ── Buttons ────────────────────────────────────────────────────────────
    if (interaction.isButton()) {
      const parts = interaction.customId.split(':');
      const type  = parts[0];
      const args  = parts.slice(1);

      try {
        // Owner access-key management buttons
        if (type === 'access') {
          return await require('../commands/config/access').handleButton(interaction, args);
        }

        // Giveaway buttons
        if (type === 'gwy_join') {
          const { handleGiveawayJoin } = require('../utils/giveawayHelper');
          return await handleGiveawayJoin(interaction, args[0]);
        }
        if (type === 'gwy_check') {
          const { handleGiveawayCheckSelf } = require('../utils/giveawayHelper');
          return await handleGiveawayCheckSelf(interaction, args[0]);
        }

        // Message-counter leaderboard pagination
        if (type === 'msglb') {
          return await require('../commands/messages/msglb').handleButton(interaction);
        }

        // Confirm / cancel (moderation + xp actions)
        if (type === 'confirm' || type === 'cancel') {
          const pendingKey = `confirm:${args.join(':')}`;
          const pending    = client.pendingConfirms?.get(pendingKey);
          if (pending) {
            client.pendingConfirms.delete(pendingKey);
            return await pending(interaction, type === 'confirm');
          }
          return;
        }

        // Help navigation (buttons)
        if (type === 'help') {
          const helpCmd = client.commands.get('help');
          if (helpCmd?.handleButton) return await helpCmd.handleButton(interaction, args);
        }

        // Embed builder buttons
        if (type === 'eb') {
          const ebCmd = client.commands.get('embedbuilder');
          if (ebCmd?.handleButton) return await ebCmd.handleButton(interaction, args, client);
        }

        // Leaderboard pagination
        if (type === 'lb') {
          const lbCmd = client.commands.get('leaderboard');
          if (lbCmd?.handleButton) return await lbCmd.handleButton(interaction, args);
        }

        // Ticket buttons
        if (['ticket_open', 'ticket_claim', 'ticket_close', 'ticket_transfer', 'ticket_reopen', 'ticket_delete'].includes(type)) {
          const ticketHandler = require('../commands/ticket/ticketHandler');
          return await ticketHandler.handleButton(interaction, type, args, client);
        }

      } catch (err) {
        logger.error(`Button error: ${interaction.customId}`, err);
        try {
          const reply = { embeds: [Embed.error('Error', `\`${err.message}\``)], flags: MessageFlags.Ephemeral };
          if (interaction.replied || interaction.deferred)
            await interaction.followUp(reply);
          else
            await interaction.reply(reply);
        } catch (_) {}
      }
    }
  },
};
