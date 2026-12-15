# What changed

## Moderation
- **Role hierarchy is now enforced** for ban, tempban, softban, kick, mute, unmute, warn, modnick and vckick, for both slash and prefix commands. A member can only act on someone whose highest role is below theirs *and* below the bot's. The server owner, yourself and the bot are always protected. (`utils/permissions.js → checkHierarchy`, `utils/commandGate.js`)
- **Delegated permissions**: each action can be given to specific roles from the dashboard, no Discord permission needed. If roles are set for an action, only those roles (+ Administrator/owner) can use it. If none are set it falls back to the old mod role. (`config/actions.js` lists every action.)
- Mod commands no longer use `setDefaultMemberPermissions`, so delegated roles can actually see and run them. **Re-deploy slash commands after updating (`npm run deploy`).**

## Bugs fixed
- Ban confirmation overwrote the success message with "Timed Out" 30s later.
- Temp bans longer than ~24.8 days were lifted early (setTimeout overflow); timed mutes were lost on restart. Both are now stored in the DB and handled by `schedulers/expiry.js`.
- `warn` count, `/warnings` and `/clearwarns` also counted notes, softbans, tempbans and mutes. Clearing warnings also cancelled pending temp-ban expiries.
- `mute` silently made the mute permanent when the duration was invalid.
- Prefix `warn` did not accept user IDs.
- Ticket transcripts only captured the last 100 messages (now up to 1000).

## Tickets
- Unlimited-style ticket types (up to 25): label, emoji, button colour, description, welcome message, own staff role and own category per type.
- Panel can be **buttons** or a **dropdown** (dropdown shows per-option descriptions); the embed also lists each type with its description.
- Configurable max open tickets per user.

## Dashboard
- Discord OAuth2 login, runs inside the bot process. Needs Manage Server in the target server (re-checked live on every request).
- Pages: Overview, Permissions (per-action role matrix + quick assign), Tickets (type editor + live preview + post panel), Settings (prefix, default mod role, log channel).

### Dashboard setup
1. Developer Portal → OAuth2: copy the **Client Secret** and add the redirect `<DASHBOARD_URL>/callback`.
2. Set `CLIENT_SECRET`, `DASHBOARD_URL` (and `PORT` if your host doesn't set it) in `.env`.
3. `npm install`, `npm run deploy`, then start the bot.

> **Security:** the original zip contained a live bot token and MongoDB password in `.env.example`. Reset the token and change the DB password, and never commit `.env`.


---
# Update 2 — Dyno-style dashboard + owner access keys

## Dashboard (Dyno-inspired layout)
Sidebar with Overview · Modules · Commands · module pages · Settings. Everything saves per page; module toggles apply instantly.
- **Modules**: Moderation, Automod, Autoroles, Welcome, Logging, Tickets, Leveling, Giveaways — each can be switched on/off (a disabled module's commands stop working).
- **Commands**: enable/disable any command; restrict by allowed/denied roles and channels.
- **Moderation**: DM on punishment, require reason, **protected roles**, mute role, default mod role, mod-log channel.
- **Automod** (real engine): spam, invites, links (domain whitelist), caps, mass mentions, emoji spam, blocked words — per-rule punishment (none/warn/mute/kick/ban), ignored roles/channels.
- **Autoroles** (instant or delayed, separate roles for bots), **Welcome** (join message/embed, DM, leave message with placeholders), **Logging** (a channel per event type; new event types are opt-in).
- **Manager roles** (Dyno-style): roles that may open the dashboard. **Recent Activity** shows who changed what.

## Owner access keys (`/access`, bot owner only)
- `/access grant user:@x [days] [scope] [label] [dm]` → generates a 24-char random password (~120-bit), shown **once**.
- `/access list` → count + every key with **Revoke** buttons, **REVOKE ALL**, paging. `/access count`, `/access revoke`.
- Login page → "Access key" tab (User ID + password).
- Security: password stored only as scrypt hash + per-key salt; constant-time compare; dummy hashing for unknown IDs; 5 wrong tries = 15-min lock; per-IP rate limit; sessions bound to IP + browser, 30-min idle / 8-hour max; **every request re-checks the DB so revoking cuts access instantly**; keys expire (max 90 days) and can be scoped to one server; owner gets a DM on every key login and lockout; HTTPS required (except localhost); cookies are HttpOnly + SameSite=Strict (+ `__Host-` prefix on HTTPS); CSRF header + origin checks; strict CSP.
- Key holders can edit settings but cannot change Manager roles.

## Not included yet
Reaction roles, custom commands, announcements, autoban, auto-delete, anti-nuke/anti-raid/verification (Wick-style).


---
# Update 3 — hosting, security review, /dashboard

- **/dashboard** (also `!dashboard`): shows managers a button that opens the dashboard directly on their server (after Discord login). `/access grant` replies also include an "Open dashboard" button.
- **Emojis:** every emoji the new bot-side code uses now lives in `config/config.js` → `EMOJIS` under `dash_*` (shield, key, lock, revoked, active, expired, ok, warning, automod, link, prev, next, refresh). Replace any value with an animated emoji such as `<a:name:id>`. Existing keys (info, role, ban, success…) are reused where they already existed. The web dashboard itself uses plain emoji because Discord custom emoji cannot render on a web page.
- **Security fixes found in my own review:**
  - Key lock-out no longer locks the *real* key holder: wrong passwords are throttled per (IP + user), so an attacker only blocks themselves.
  - Behind a proxy (all free hosts) the rate limit would have treated every visitor as one IP; an https `DASHBOARD_URL` now trusts exactly one proxy hop by default (`TRUST_PROXY` overrides).
  - Prefix moderation commands now check **every** mentioned member and every ID argument against the hierarchy (no argument-order tricks).
  - Prototype-style keys (`__proto__`) are rejected by the dashboard API.
  - Limited concurrent password hashing (a login flood can no longer exhaust a 512 MB host).
  - Logout needs the same-origin header; `/login` is rate-limited; removed an unused direct `mongodb` dependency; `npm audit fix` applied for `undici` and `ws`.
- Added `Dockerfile`, `.dockerignore`, `/healthz` endpoint and `HOSTING.md`.


---
# Update 4 — deploy command, new look, instant sync, more modules

## Deploying slash commands
- `npm run deploy` (uses `GUILD_ID` for an instant single-server deploy, otherwise global).
- **`/deploy`** or **`!deploy [guild|global]`** — bot owner only, runs from inside Discord.
- `AUTO_DEPLOY=true` in `.env` registers commands on startup only when they changed.

## Dashboard redesign
Aurora-gradient theme with glass cards, colour-coded modules, emoji everywhere, animated login page (Discord / Access key tabs), hero banner per page, skeleton loading, toasts, mobile layout, **dark/light toggle**, and a **Live** indicator.

## Instant sync (two-way)
- Dashboard saves apply to the bot immediately (caches are cleared) — no restart, no waiting.
- Changes made by **bot commands** (e.g. `/setprefix`, mod-role/log-channel commands) now show up in open dashboards live.
- If **someone else** edits the same server, your page refreshes (or warns you if you have unsaved edits).
- Roles/channels created, renamed or deleted in Discord appear in the pickers within ~1 second.
- Revoking an access key ends that person's open dashboard instantly.
- Implemented with Server-Sent Events (`/api/guilds/:id/events`); no extra services.

## New modules
- **🚨 Anti-Raid:** join-flood detection with raid mode (alert / kick / ban), minimum account age, block default-avatar accounts, alert channel. Bots and the owner are never touched.
- **✨ Custom Commands:** make `!name` commands with placeholders ({user} {username} {tag} {server} {membercount} {channel} {args}), optional embed. Names that clash with built-in commands are rejected.
- Logging has a new event: Anti-raid alerts.

## Still not built
Reaction roles, announcements, autoban, anti-nuke (audit-log based), verification gate.


---
# Update 5 — GwyVouchBot merge, new /help, public-launch pass

## Merged from GwyVouchBot_prank_v6.zip
- Replaced the old giveaway system with the uploaded one: `gstart gdrop gend greroll gpause gresume glist ginfo gcheck gstats gdelete gwyedit` (+ `gedit` alias), the giveaway helper/scheduler (restart recovery), bonus-entry role sync, requirement tracking, DM-to-winner.
- Added the **3-word message counter**: `/msg /msgchannel /msglb /msgincrease /msgdecrease`.
- Added `setgwyblacklist, setgwylog, setgwymanager, setgwyroles, setbotadmin, setroleicon` (replacing PremiumBot's older versions of the gwy ones).
- **Not included on purpose:** every vouch command/model/setting, and `gwylock` (a hidden prefix command that secretly forced a predetermined winner — removed together with the `fixedWinnerId` field and override in the draw). In this build winners are always random; the Terms of Service say so.
- `setmsgchannel` (XP counting) lost its `msgchannel` alias, which now belongs to the 3-word counter command.

## New /help
Built from the live command list (88 commands incl. everything above), so nothing can be missing: dropdown by category, paging, "Dashboard features" page (shows which modules are on and this server's custom commands), A–Z page, `/help command:<name>` with autocomplete, usage/aliases/permissions, owner-only commands hidden, menu locked to the user who opened it. Icons are in `config.HELP_EMOJIS` (animatable).

## Dashboard
New **Giveaways** (manager role, log channel, excluded role, bonus-entry roles) and **Message Counter** (channels) pages; new **Message Counter** module toggle.

## Public-launch pass
- `/invite` (least-privilege permissions instead of Administrator), `/privacy`, `/deletedata` (confirm → wipes everything for the server).
- `guildCreate` welcome message; `guildDelete` marks the server and **purges its data after 30 days** (cancelled if the bot is re-added).
- Privacy Policy + Terms of Service pages served at `/privacy` and `/terms` (templates in `dashboard/legal/`).
- Presence intent is now optional (`PRESENCE_INTENT`, default off); `membercount` no longer fetches huge member lists.
- Duplicate-message guard, missing-export/emoji static check passed, README, `LAUNCH.md`.


---
# Update 6 — fixes & polish

## /access, /deploy
- **Cause found:** both were registered as "Administrator-only" (`default_member_permissions = 0`), so Discord hid or blocked them for a bot owner who is not an Administrator of that server. They are now visible to everyone in the menu and the **owner check happens in code** (`OWNER_IDS` / application owner).
- If you are not recognised as owner the reply now shows your user ID and tells you to put it in `OWNER_IDS`; startup prints which owners were detected.
- **You must re-register slash commands once** (`npm run deploy` or `/deploy`) so Discord drops the old permission setting.

## /help restored
Your original help menu is back (same look, animated emojis, command buttons, detail pages) with every missing command added: giveaway commands, the new Message Counter category, `/dashboard`, `/invite`, `/privacy`, `/deletedata`, `/setbotadmin`, `/setroleicon`, `/setgwyblacklist` and the owner-only `/access` + `/deploy` (shown only to owners). Long categories are paged (10 per page). Any future command that is not in the catalog is added automatically.

## Emojis → config
- All emoji I had hard-coded now come from `config.EMOJIS`. Where one of your existing (animated) emojis fits, it is used (success, warn, lock, shield, robot, link, clock, nuke, delete, online, role, …).
- New emojis that had no animated equivalent are in one clearly marked block in `config/config.js` ("NEW emojis added in this update") so you can animate them later: nav arrows, yes/no, palette, idle/dnd/offline, channel types, badges, softban, embed-builder buttons, etc.
- Also moved the existing hard-coded ones in `/modlogs`, `/nuke`, `/channelinfo`, `/roleinfo`, `/membercount`, `/serverinfo`, `/userinfo`, `/embedbuilder`, leaderboards and the message-counter paging into config.

## Colours, images & a new Auto Responder
- New **Auto Responder** module: triggers (contains / whole word / exact / starts with), per-rule cooldown and channel limits, ignored roles/channels.
- **Custom Commands, Auto Responder, Welcome (join / DM / leave)** now have: embed on/off, **colour picker**, title, footer, **image/GIF URL**, thumbnail URL. The ticket panel has a colour picker too.
- Images are https links (Discord shows them; the bot never downloads them, so there is no server-side file fetching). With embeds off, the image link is placed under the text and Discord previews it.

## Dashboard speed
Not caused by localhost. The glass-blur, drifting background and always-on animations are heavy on integrated GPUs. They are now **off by default** ("⚡ Lite mode"); the top-bar button turns "✨ Effects" on. Also: no re-played animations on every click, debounced command search, long lists render lazily.


---
# Update 7 — emoji crashes (/help, /access list, /access revoke)

- **`/help` — `COMPONENT_INVALID_EMOJI`:** Discord rejects a whole message if one menu/button emoji is not usable by the bot (e.g. the `3_message` emoji belongs to a server this bot is not in). 
- **"Expected the value to not be null":** thrown by discord.js when a button/menu emoji is empty or malformed. `config.EMOJIS.search` was an empty string — now `🔍`.
- **New `utils/emojiGuard.js`** (loaded first in `index.js`): every button/menu emoji is validated. Empty, malformed or inaccessible custom emojis are *left out instead of crashing the command*, and the console prints which emoji and which file used it (`[EmojiGuard] ignoring emoji …`). If a button would end up with neither label nor emoji it gets a text label.
- **Startup report:** the bot checks every custom emoji in `config/config.js`, lists the ones it cannot use, and swaps those for plain emojis in message text so you never see `:name:` garbage.
- **`npm run emojis:migrate`:** copies the config's custom emojis that this bot cannot use into the bot's own *Application Emojis* (they work in every server) and saves `config/emoji-map.json`, which is applied automatically on startup. Your `config.js` is never rewritten. (Alternative: invite the bot to the server that owns the emojis.)
