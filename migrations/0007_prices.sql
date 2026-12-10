-- Daily price history from CoinGecko, kept forever so "All" grows past the API's own window.
-- src = 'pool': full OHLCV candle of the coin's main DEX pool (on-chain API, ~6 months back on the demo plan)
-- src = 'agg':  daily close and volume across all markets (coins API, 1 year back on the demo plan); no open/high/low
CREATE TABLE price_daily (
  slug TEXT NOT NULL,
  day TEXT NOT NULL,
  open REAL,
  high REAL,
  low REAL,
  close REAL NOT NULL,
  volume REAL,
  src TEXT NOT NULL,
  PRIMARY KEY (slug, day)
);
