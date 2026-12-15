# 🚀 Going public — checklist

## 1. Secrets (do first)
- [ ] Reset the bot token and the MongoDB password (the original zip contained live ones). Never commit `.env`.
- [ ] `OWNER_IDS` contains only you (everyone on a Discord *team* that owns the app also counts as an owner).

## 2. Discord Developer Portal
- [ ] **Bot → Public Bot: ON.** Add an app name, icon, description and tags.
- [ ] **General Information → Terms of Service URL** = `<DASHBOARD_URL>/terms`, **Privacy Policy URL** = `<DASHBOARD_URL>/privacy` (set `CONTACT_EMAIL` first; both pages are served by the bot).
- [ ] Intents: enable **Server Members** and **Message Content**. Leave **Presence** off (`PRESENCE_INTENT=false`) unless you need online counts.
- [ ] OAuth2 → Redirects → `<DASHBOARD_URL>/callback`.
- [ ] Use the invite from `/invite` (least-privilege permissions, not Administrator).

## 3. Verification & privileged intents
- Bots in **75+ servers** must verify; at **100 servers** Server Members + Message Content need Discord's approval.
- Be ready to explain: *Message Content* → prefix commands, automod, custom commands, message counter (text is not stored). *Server Members* → welcome/autoroles, anti-raid, moderation, giveaway requirements.
- Verification needs working Privacy/Terms URLs — already provided.

## 4. Before the first public server
- [ ] `npm run deploy` (global deploy takes up to an hour).
- [ ] Walk through on a private test server: `/help`, `/dashboard`, a giveaway start→end→reroll, a ticket, an automod rule, a ban with a lower role (should be blocked), `/privacy`, `/deletedata`.
- [ ] Give the bot a role **above** the roles it moderates (hierarchy cannot be bypassed).
- [ ] Run on an always-on host (see `HOSTING.md`); turn on Atlas backups.

## 5. Know the limits
- Runs as **one process**. Past **~2,500 servers** Discord requires sharding — that needs a refactor (the dashboard reads live data from the same process).
- Legal pages are templates, not legal advice — have them reviewed for your region.
- Giveaway hosts are responsible for their prizes (stated in the Terms).
- Listing sites (top.gg etc.) need the bot online and a description — use the feature list in `README.md`.
