# Spark v3

Site of [justspark.fun](https://justspark.fun)'s investor tracker, live at **[app.justspark.fun](https://app.justspark.fun)**.

Track the MetaDAO ownership coins you hold: add one or more wallets (or open `app.justspark.fun/<wallet>`) to detect them, with balances resynced on the server each time the app opens (coins below $1 are ignored), then follow each coin's figures (price, NAV, treasury, runway, holders, conviction), governance votes and the week's news, summarised in bullet points with a link to every original source.

## Stack

- One Cloudflare Worker (`worker/`) serving the React app (`src/`, Vite + Tailwind v4) and the API, with a D1 database (`migrations/`).
- A cron every 10 minutes collects 01Resolved figures and proposals, X posts, the public Telegram channel and Helius data, then cleans, themes and scores them, raises alerts and writes the weekly summaries.
- `collector-telegram/` reads private Telegram groups on a separate machine and posts whitelisted messages to the Worker. Its session stays on that machine.

## Develop

```
npm install
npx wrangler d1 migrations apply sparkv3-db --local
npx wrangler dev --port 8787 --test-scheduled   # API + cron
npm run dev                                      # front on Vite, /api proxied to 8787
```

API keys are Worker secrets (`wrangler secret put NAME`) and, locally, live in `.dev.vars`, which is never committed. The operations guide (in French) is in [SUIVI.md](SUIVI.md).

Spark summarises, it does not advise: nothing here is investment advice.
