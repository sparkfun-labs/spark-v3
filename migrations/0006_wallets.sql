-- Several wallets per investor, and their balances kept on the server so they can be resynced
ALTER TABLE users ADD COLUMN wallets TEXT NOT NULL DEFAULT '[]';
UPDATE users SET wallets = json_array(wallet) WHERE wallet IS NOT NULL;

-- Latest ownership-coin balances per wallet (read-only data from 01Resolved)
CREATE TABLE wallet_holdings (
  wallet TEXT NOT NULL,
  slug TEXT NOT NULL,
  balance REAL NOT NULL,
  value REAL,
  PRIMARY KEY (wallet, slug)
);

CREATE TABLE wallet_syncs (
  wallet TEXT PRIMARY KEY,
  synced_at TEXT NOT NULL
);
