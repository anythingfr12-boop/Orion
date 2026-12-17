# 🛡️ Premium Discord Bot

Moderation with **role hierarchy**, **giveaways**, **tickets**, **automod**, **anti-raid**, **logging**, **welcome/autoroles**, **leveling**, a **minimum 3-word message counter**, custom commands — all configurable from a **web dashboard**.

## Quick start (local)
```bash
npm install
cp .env.example .env        # fill TOKEN, MONGO_URI, CLIENT_ID (+ CLIENT_SECRET, DASHBOARD_URL for the dashboard)
npm run deploy              # register slash commands (set GUILD_ID in .env for an instant, single-server deploy)
npm start
```
Dashboard locally: `DASHBOARD_URL=http://localhost:3000` and add `http://localhost:3000/callback` as a Redirect in the Discord Developer Portal.

## Highlights
- **/help** — the classic category menu with command buttons and detail pages; any command missing from the catalog is added automatically.
- **Moderation**: hierarchy enforced on every action, delegated per-role permissions, protected roles, automod, anti-raid, mod logs.
- **Giveaways**: `/gstart /gdrop /gend /greroll /gpause /gresume /glist /ginfo /gcheck /gstats /gdelete /gwyedit` — bonus-entry roles, requirements, live embeds. Winners are always drawn at random.
- **Dashboard**: modules, commands, permissions, automod, anti-raid, autoroles, welcome, logging, tickets, giveaways, message counter, auto responder, custom commands — live-synced, with colour + image options on every embed.
- **Owner tools**: `/access` (exclusive dashboard keys), `/deploy`.
- **Privacy**: `/privacy`, `/deletedata`, automatic purge 30 days after the bot is removed from a server.

## Custom emojis
The emojis live in `config/config.js`. If this bot is not in the server that owns them, run `npm run emojis:migrate` once (copies them to the bot as Application Emojis). The bot never crashes on a bad emoji — it logs `[EmojiGuard]` lines telling you which one to fix.

## Docs
`LAUNCH.md` — go-public checklist · `HOSTING.md` — free hosting & domains · `CHANGES.md` — change log
