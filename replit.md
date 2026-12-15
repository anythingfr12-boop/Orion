# PremiumBot — Discord Bot

## Overview
A high-performance, feature-rich Discord bot built with discord.js v14. Supports slash commands and prefix commands, with systems for moderation, giveaways, XP/leveling, and ticket management.

## Tech Stack
- **Runtime:** Node.js >= 18.0.0
- **Language:** JavaScript
- **Discord Library:** discord.js v14
- **Database:** MongoDB (via mongoose)
- **Package Manager:** npm

## Project Structure
- `index.js` — Main entry point; initializes Discord client, connects MongoDB, loads handlers
- `commands/` — Slash + prefix commands organized by category (config, giveaway, moderation, ticket, utility, xp)
- `events/` — Discord event listeners (ready, messageCreate, interactionCreate, etc.)
- `handlers/` — Dynamic command/event loaders and slash command deployment script
- `models/` — Mongoose schemas (User, Guild, Giveaway, Ticket, TicketPanel)
- `utils/` — Helper modules (embedBuilder, logger, xpUtils, permissions)
- `config/` — Global config (colors, emojis, default behavior)
- `schedulers/` — Timed tasks (XP reset cycles)
- `start.sh` — Startup wrapper that loads env from `.env.example` before running `node index.js`

## Required Secrets / Env Vars
- `TOKEN` — Discord bot token from the Discord Developer Portal
- `MONGO_URI` — MongoDB connection URI
- `CLIENT_ID` — Discord application/bot client ID
- `GUILD_ID` — (Optional) Guild ID for dev/test slash command deployment

## Running the Bot
- Workflow **Start Bot** runs `bash start.sh` automatically (console output)
- `npm start` — Start directly (requires env vars in process)
- `npm run dev` — Start with nodemon
- `npm run deploy` — Register slash commands with Discord

## Ticket System
- Tickets created via `/ticketpanel` panel with 5 types: Support, Donate, Partner, Report, Other
- **Permission model:** ticket owner can close their own ticket; anyone with the configured Staff or Admin role (or server Administrator perm) can claim, close, reopen, transfer, or delete
- Staff role is **snapshotted** on the Ticket record at creation time (fields: `staffRoleId`, `adminRoleId`) so permissions work correctly even if the panel config changes later
- **Close flow:** locks owner's send permission, shows Reopen + Delete Channel buttons (no auto-delete)
- **Delete Channel button:** staff-only, deletes the channel after 3 seconds with a confirmation message
- GIF URLs are validated before use; Discord CDN attachment links and external hosts (Giphy, Tenor, etc.) all supported

## Changelog (latest)
- Fixed ticket close flow: removed accidental auto-delete, replaced with manual "Delete Channel" button
- Added `ticket_delete` button type and handler
- Staff/admin role IDs snapshotted onto Ticket records at open time
- Added URL validation (`safeUrl`) in embed builder to handle Discord CDN and attachment links gracefully
- Added GIF URL validation in `/ticketpanel` command with helpful error message
- Added `report` ticket type to panel messages schema (previously missing)
- Removed emoji objects from action row buttons (kept labels only) to avoid failures if custom emoji IDs are inaccessible
- Fixed interactionCreate to route `ticket_delete` button type
