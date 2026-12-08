-- Spark v3 · investor tracking. Every metric column is nullable on purpose:
-- a missing value is shown as "data not available", never as zero.

CREATE TABLE projects (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  ticker TEXT,
  mint TEXT,
  image TEXT,
  tagline TEXT,
  description TEXT,
  x_handle TEXT,
  team_x TEXT NOT NULL DEFAULT '[]',        -- JSON array of team member handles (affiliates, filled by hand)
  telegram TEXT,                            -- public link
  telegram_public TEXT,                     -- channel name readable at t.me/s/<name>, if any
  telegram_chat_id TEXT,                    -- numeric group id for the MTProto whitelist
  links TEXT NOT NULL DEFAULT '{}',         -- JSON: website, dune, defillama…
  search_terms TEXT NOT NULL DEFAULT '[]',  -- JSON: words that must appear for an X search hit to count
  tier TEXT NOT NULL DEFAULT 'later',       -- v1 | later
  enabled INTEGER NOT NULL DEFAULT 0,       -- 1 = full collection (X, Telegram, Helius, Grok, AI summaries)
  ico_price REAL,
  ico_started_at TEXT,
  updated_at TEXT
);

-- Hourly financial snapshot (01Resolved)
CREATE TABLE metrics (
  slug TEXT NOT NULL,
  ts TEXT NOT NULL,
  price REAL, change24h REAL, change7d REAL,
  mcap REAL, fdv REAL, liquidity REAL, volume24h REAL,
  nav REAL, nav_as REAL, premium_pct REAL,
  monthly_allowance REAL, allowance_drawn REAL, allowance_remaining REAL, allowance_renews_at TEXT,
  runway_min REAL, runway_max REAL,
  holders INTEGER, top5_pct REAL, ico_return_pct REAL,
  PRIMARY KEY (slug, ts)
);

-- Everything collected from X, Telegram, Grok and 01Resolved events, one row per element
CREATE TABLE items (
  id TEXT PRIMARY KEY,          -- <source>:<external id>
  slug TEXT NOT NULL,
  source TEXT NOT NULL,         -- x_project | x_team | x_search | telegram | grok | resolved
  kind TEXT NOT NULL,           -- tweet | reply | message | proposal | sentiment | event
  author TEXT,
  url TEXT,
  text TEXT,
  ts TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}',
  hash TEXT,
  processed INTEGER NOT NULL DEFAULT 0,
  noise TEXT,                   -- null = kept, otherwise the reason it was dropped
  theme TEXT,                   -- governance | treasury | product | team | community
  score REAL,
  critical INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX items_slug_ts ON items (slug, ts);
CREATE INDEX items_unprocessed ON items (processed);
CREATE INDEX items_hash ON items (hash);

CREATE TABLE proposals (
  pubkey TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  title TEXT,
  status TEXT,
  result TEXT,
  created_at TEXT,
  ends_at TEXT,
  volume REAL,
  traders INTEGER,
  spread REAL,
  threshold REAL,
  updated_at TEXT
);
CREATE INDEX proposals_slug ON proposals (slug, ends_at);

-- Daily snapshot of the largest holders, kept from day one so conviction can be measured over time
CREATE TABLE holder_snapshots (
  slug TEXT NOT NULL,
  day TEXT NOT NULL,
  owner TEXT NOT NULL,
  balance REAL,
  rank INTEGER,
  pct REAL,
  label TEXT,
  excluded INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, day, owner)
);

CREATE TABLE ico_wallets (
  slug TEXT NOT NULL,
  owner TEXT NOT NULL,
  first_at TEXT,
  orgs TEXT,
  PRIMARY KEY (slug, owner)
);

CREATE TABLE conviction (
  slug TEXT NOT NULL,
  day TEXT NOT NULL,
  lt_supply_pct REAL,         -- % of outside supply held by long-term holders
  quality_holders INTEGER,
  tracked_holders INTEGER,
  method TEXT,                -- ico-proxy while history < 30 days, then snapshots
  detail TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (slug, day)
);

-- Helius cross-holdings
CREATE TABLE watched_tokens (
  symbol TEXT PRIMARY KEY,
  mint TEXT,                  -- optional: when set, matching is by mint instead of symbol
  name TEXT,
  category TEXT,
  note TEXT
);
CREATE TABLE helius_queue (
  day TEXT NOT NULL,
  owner TEXT NOT NULL,
  slugs TEXT NOT NULL,        -- JSON array of projects this wallet is a top holder of
  done INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, owner)
);
CREATE TABLE wallet_tokens (
  day TEXT NOT NULL,
  owner TEXT NOT NULL,
  mint TEXT NOT NULL,
  symbol TEXT,
  amount REAL,
  value_usd REAL,
  PRIMARY KEY (day, owner, mint)
);

-- Raw API responses that only feed the project page (charts, tranches, unlocks…)
CREATE TABLE cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  ts TEXT NOT NULL
);

CREATE TABLE summaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  engine TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX summaries_slug ON summaries (slug, created_at);

CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',   -- draft | approved | sent
  engine TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  approved_at TEXT,
  sent_at TEXT
);

CREATE TABLE alerts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  kind TEXT NOT NULL,
  severity TEXT NOT NULL,     -- critical | important
  title TEXT NOT NULL,
  body TEXT,
  url TEXT,
  ts TEXT NOT NULL,
  notified_at TEXT
);
CREATE INDEX alerts_ts ON alerts (ts);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  wallet TEXT,
  email TEXT,
  telegram_chat_id TEXT,
  follows TEXT NOT NULL DEFAULT '[]',
  notify_weekly INTEGER NOT NULL DEFAULT 1,
  notify_alerts INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE tasks (
  name TEXT PRIMARY KEY,
  period_key TEXT,            -- which hour/day/week the last completed run covered
  cursor INTEGER NOT NULL DEFAULT 0,
  last_run TEXT,
  last_ok TEXT,
  last_error TEXT,
  runs INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Alert thresholds: proposals from the brief, to validate with Mathis
INSERT INTO settings (key, value) VALUES
  ('alert_treasury_move_pct', '10'),
  ('alert_premium_below_pct', '0'),
  ('alert_premium_drop_pts', '50'),
  ('alert_conviction_drop_pts', '5'),
  ('alert_quality_exit_pct', '50'),
  ('quality_hold_days', '30'),
  ('quality_max_reduction_pct', '20'),
  ('helius_top_holders', '200'),
  ('holders_snapshot_size', '1000');

INSERT INTO watched_tokens (symbol, name, category, note) VALUES
  ('CARDS', 'Collector Crypt', 'Collectibles', 'mint à confirmer'),
  ('HYPE', 'Hyperliquid (bridgé)', 'Hors Solana', 'pas natif sur Solana : seule la version bridgée est visible'),
  ('ZEC', 'Zcash (bridgé)', 'Hors Solana', 'pas natif sur Solana : seule la version bridgée est visible'),
  ('USDY', 'Ondo US Dollar Yield', 'RWA', 'liste RWA à compléter'),
  ('PRCL', 'Parcl', 'RWA', 'liste RWA à compléter'),
  ('SYRUPUSDC', 'Maple syrupUSDC', 'RWA', 'liste RWA à compléter');

INSERT INTO projects (slug, name, ticker, mint, x_handle, telegram, telegram_public, links, search_terms, tier, enabled) VALUES
  ('credible', 'Credible Finance', 'CRED', 'CREDBHvVqREBCAxMihzr8D1nepHMr2gmQoZWpmgGmeta', 'crediblefin', 'https://t.me/crediblefinance', NULL,
   '{"dune":"https://dune.com/credible/stats","defillama":"https://defillama.com/protocol/credible-finance"}',
   '["credible","crediblefin","CREDBHvVqREBCAxMihzr8D1nepHMr2gmQoZWpmgGmeta"]', 'v1', 1),
  ('umbra', 'Umbra', 'UMBRA', 'PRVT6TB7uss3FrUd2D9xs2zqDBsa3GbMJMwCQsgmeta', 'UmbraPrivacy', NULL, NULL,
   '{"defillama":"https://defillama.com/protocol/umbra-privacy-v2"}',
   '["umbra","umbraprivacy","PRVT6TB7uss3FrUd2D9xs2zqDBsa3GbMJMwCQsgmeta"]', 'v1', 1),
  ('rip-cars', 'Rip Cars', 'CARS', 'CARSsxWPkpQWvfyRBwfGMGvysJBHdHGfE46X5MNgmeta', 'ripcars', 'https://t.me/Rip_Cars', 'Rip_Cars',
   '{"website":"https://ripcars.io"}',
   '["rip cars","ripcars","rip.cars","CARSsxWPkpQWvfyRBwfGMGvysJBHdHGfE46X5MNgmeta"]', 'v1', 1),
  ('metadao', 'MetaDAO', 'META', 'METAwkXcqyXKy1AtsSgJ8JiUHwGCafnZL38n3vYmeta', 'MetaDAOProject', 'https://tg.metadao.fi', NULL,
   '{"defillama":"https://defillama.com/protocol/metadao-treasuries"}',
   '["metadao","futarchy","METAwkXcqyXKy1AtsSgJ8JiUHwGCafnZL38n3vYmeta"]', 'v1', 1);
