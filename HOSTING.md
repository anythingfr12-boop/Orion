# Hosting guide (free options)

The bot and the dashboard run in **one Node process**, so one host is enough. You also need a free MongoDB (Atlas M0).

## Which host?
| Host | 24/7? | Catch |
|---|---|---|
| **Oracle Cloud "Always Free" VM** | Yes, never sleeps | Best option. Needs a card for signup; free capacity is sometimes unavailable in a region (try another); Oracle can reclaim VMs that sit almost idle for 7 days. You administer Linux yourself. |
| **Render (free web service)** | Only while it gets traffic | Sleeps after 15 min without HTTP traffic, 512 MB RAM, ephemeral disk. Works if an uptime pinger hits `https://<your-app>/healthz` every ≤10 min (check Render's terms). |
| **Koyeb free** | Policies have changed — check | Recent sources say the free instance scales to zero after ~1 h idle. Same pinger trick applies. |
| **Your own PC / Raspberry Pi** | While powered on | Truly free; needs a tunnel (e.g. Cloudflare Tunnel) for the dashboard. |
| Fly.io / Railway | No | No real free tier for new accounts (trial credits only). |
| "Free bot hosts" (panels) | Often | You hand them your bot token and DB password. Only use ones you trust; rotate secrets if you stop. |

Free tiers change often — confirm on the provider's pricing page before committing.

## 1. MongoDB Atlas (free M0)
1. Create a free cluster, add a database user with a **long random password**.
2. Network Access: hosts with changing IPs need `0.0.0.0/0`. If your host has a fixed IP (Oracle), allow only that IP.
3. Copy the connection string into `MONGO_URI`.

## 2. Discord Developer Portal
- Bot → enable **Server Members**, **Message Content** and **Presence** intents (the bot requests them).
- OAuth2 → copy **Client Secret** → `CLIENT_SECRET`.
- OAuth2 → Redirects → add `https://<your-domain>/callback` (exact match).

## 3. Environment variables (set them in the host's dashboard — never commit `.env`)
`TOKEN, MONGO_URI, CLIENT_ID, CLIENT_SECRET, DASHBOARD_URL (https://…, no trailing slash), OWNER_IDS`  
Hosts that provide `PORT` are handled automatically. HTTPS must be provided by the host (Render/Koyeb do this; on Oracle use Caddy or Cloudflare Tunnel).

## 4. Deploy
**Render:** New → Web Service → connect your repo → Runtime *Docker* (a Dockerfile is included) → add the env vars → Health check path `/healthz`.  
**Oracle / any VPS:**
```bash
sudo apt update && sudo apt install -y nodejs npm   # Node 18+ (or use nvm for Node 20)
git clone <your repo> bot && cd bot && npm install --omit=dev
cp .env.example .env && nano .env
npm run deploy                       # registers slash commands
sudo npm i -g pm2 && pm2 start index.js --name bot && pm2 save && pm2 startup
# HTTPS for the dashboard (example with Caddy):  dashboard.example.com { reverse_proxy localhost:3000 }
```

## 5. Hardening checklist
- [ ] Token and DB password were rotated (the original zip contained live ones).
- [ ] `.env` is in `.gitignore` and never uploaded; use the host's secret store.
- [ ] `OWNER_IDS` contains only you. (Everyone on a Discord *team* that owns the application also counts as an owner.)
- [ ] The bot role has only the permissions it needs (not Administrator, unless you really want it).
- [ ] Atlas user has a unique strong password; IP allow-list is as tight as your host allows.
- [ ] Run `npm audit` now and then. Optional: `npm install mongoose@9` clears the last audit warning (driver advisory) — test on a copy first.
