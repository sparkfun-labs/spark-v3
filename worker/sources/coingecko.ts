import type { Env, Project } from '../env'
import { Budget, HttpError, OutOfBudget, batchChunks, getCache, getJson, num, putCache } from '../lib'

/**
 * CoinGecko: the daily price history behind the price/NAV chart (01Resolved gives the NAV).
 * A demo key works on api.coingecko.com; a paid key (COINGECKO_PRO=1) on pro-api.coingecko.com.
 */
const base = (env: Env) => (env.COINGECKO_PRO ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3')

// The demo plan allows 30 calls a minute: stay under it within one isolate, resume on the next tick otherwise
const PER_MINUTE = 25
let minute = 0
let calls = 0

async function cg<T = any>(env: Env, budget: Budget, path: string): Promise<T> {
  const m = Math.floor(Date.now() / 60000)
  if (m !== minute) {
    minute = m
    calls = 0
  }
  if (calls >= PER_MINUTE) throw new OutOfBudget()
  calls++
  const header = env.COINGECKO_PRO ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'
  return getJson<T>(budget, base(env) + path, { headers: { [header]: env.COINGECKO_API_KEY!, accept: 'application/json' } })
}

const DAY = 86400
const dayOf = (sec: number) => new Date(sec * 1000).toISOString().slice(0, 10)

type Pool = { pool: string | null; name?: string; at: string }

/**
 * The coin's most traded pool on Solana over the last 24 hours, rechecked weekly (liquidity moves between pools).
 * Not the deepest: abandoned pools keep a large reserve on paper with no trade for months. No pool traded: none,
 * and the coin follows its daily close across all markets.
 */
async function mainPool(env: Env, budget: Budget, p: Project): Promise<Pool> {
  const cached = (await getCache<Pool>(env, `cgpool:${p.slug}`))?.value
  if (cached && Date.now() - Date.parse(cached.at) < 7 * DAY * 1000) return cached
  let pool: Pool = { pool: null, at: new Date().toISOString() }
  try {
    const r = await cg<{ data: any[] }>(env, budget, `/onchain/networks/solana/tokens/${p.mint}/pools`)
    const vol = (x: any) => num(x.attributes?.volume_usd?.h24) ?? 0
    const best = (r.data ?? [])
      .filter((x) => vol(x) > 0)
      .sort((a, b) => vol(b) - vol(a) || (num(b.attributes?.reserve_in_usd) ?? 0) - (num(a.attributes?.reserve_in_usd) ?? 0))[0]
    if (best) pool = { pool: best.attributes.address, name: best.attributes.name, at: pool.at }
  } catch (e) {
    if (!(e instanceof HttpError && e.status === 404)) throw e
  }
  await putCache(env, `cgpool:${p.slug}`, pool)
  return pool
}

// Each coin is refreshed every 6 hours at most: ~5,000 calls a month for 42 coins, half the demo key's 10,000
const REFRESH_MS = 6 * 3600 * 1000

/**
 * Every 6 hours (the task runs every 3, coins refreshed less than 6 hours ago are skipped): today's and the last days' candles of the main pool. The first time for a coin,
 * also the history: a year of daily closes across all markets, then the pool's daily candles over them.
 */
export async function collectPrices(env: Env, budget: Budget, p: Project) {
  // Only ownership coins show the price/NAV chart
  if (!p.mint || p.kind !== 'ownership') return
  const pool = await mainPool(env, budget, p)
  const have = await env.DB.prepare('SELECT COUNT(*) AS n FROM price_daily WHERE slug = ?').bind(p.slug).first<{ n: number }>()
  const backfill = !have?.n
  const last = (await getCache<string>(env, `cgat:${p.slug}`))?.value
  if (!backfill && last && Date.now() - Date.parse(last) < REFRESH_MS - 600_000) return { rows: 0, skipped: true }
  const rows: D1PreparedStatement[] = []

  if (backfill) {
    try {
      const r = await cg<{ prices: [number, number][]; total_volumes: [number, number][] }>(env, budget, `/coins/solana/contract/${p.mint}/market_chart?vs_currency=usd&days=365&interval=daily`)
      const vol = new Map((r.total_volumes ?? []).map(([t, v]) => [t, v]))
      // The first point only opens the window. A point at 00:00 UTC is the close of the day before; any other point (listing, current price) is its own day
      const byDay = new Map<string, { close: number; volume: number | null }>()
      for (const [t, v] of (r.prices ?? []).slice(1)) byDay.set(dayOf(t % (DAY * 1000) === 0 ? t / 1000 - 1 : t / 1000), { close: v, volume: vol.get(t) ?? null })
      for (const [d, x] of byDay)
        rows.push(
          env.DB.prepare(`INSERT OR IGNORE INTO price_daily (slug, day, close, volume, src) VALUES (?, ?, ?, ?, 'agg')`).bind(p.slug, d, x.close, x.volume),
        )
    } catch (e) {
      // Not listed on CoinGecko's coins API: the pool candles alone will do
      if (!(e instanceof HttpError && e.status === 404)) throw e
    }
  }

  // No DEX pool: the daily close across all markets keeps the coin current after the backfill
  if (!backfill && !pool.pool) {
    try {
      const r = await cg<{ prices: [number, number][]; total_volumes: [number, number][] }>(env, budget, `/coins/solana/contract/${p.mint}/market_chart?vs_currency=usd&days=3&interval=daily`)
      const vol = new Map((r.total_volumes ?? []).map(([t, v]) => [t, v]))
      for (const [t, v] of (r.prices ?? []).slice(1))
        rows.push(
          env.DB.prepare(
            `INSERT INTO price_daily (slug, day, close, volume, src) VALUES (?, ?, ?, ?, 'agg')
             ON CONFLICT(slug, day) DO UPDATE SET close = excluded.close, volume = excluded.volume WHERE src = 'agg'`,
          ).bind(p.slug, dayOf(t % (DAY * 1000) === 0 ? t / 1000 - 1 : t / 1000), v, vol.get(t) ?? null),
        )
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 404)) throw e
    }
  }

  if (pool.pool) {
    // The coin's own candles, whichever side of the pool it is on (token=base would give the other token's when the coin is quoted)
    const r = await cg<any>(env, budget, `/onchain/networks/solana/pools/${pool.pool}/ohlcv/day?limit=${backfill ? 1000 : 4}&currency=usd&token=${p.mint}`)
    const candles = (r?.data?.attributes?.ohlcv_list ?? []) as number[][]
    // The pool stopped trading: pick another on the next run instead of waiting for the weekly check
    if (!candles.some(([t]) => Date.now() / 1000 - t < 3 * DAY)) await putCache(env, `cgpool:${p.slug}`, { ...pool, at: new Date(0).toISOString() })
    for (const [t, o, h, l, c, v] of candles)
      rows.push(
        env.DB.prepare(
          `INSERT INTO price_daily (slug, day, open, high, low, close, volume, src) VALUES (?, ?, ?, ?, ?, ?, ?, 'pool')
           ON CONFLICT(slug, day) DO UPDATE SET open = excluded.open, high = excluded.high, low = excluded.low, close = excluded.close, volume = excluded.volume, src = 'pool'`,
        ).bind(p.slug, dayOf(t), o, h, l, c, v),
      )
  }
  await batchChunks(env, rows)
  await putCache(env, `cgat:${p.slug}`, new Date().toISOString())
  return { rows: rows.length, backfill }
}
