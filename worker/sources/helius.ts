import type { Env } from '../env'
import { Budget, batchChunks, day, getJson, projects, setting } from '../lib'

/**
 * Once a day: queue the largest outside holders of each tracked project.
 * Wallets are then read a few at a time on every tick, so the daily cost stays
 * at (top N × projects) calls, never one call per wallet per hour.
 */
export async function fillQueue(env: Env) {
  const top = await setting(env, 'helius_top_holders', 200)
  const latest = await env.DB.prepare('SELECT MAX(day) AS d FROM holder_snapshots').first<{ d: string | null }>()
  if (!latest?.d) return 0
  const owners = new Map<string, string[]>()
  for (const p of await projects(env, 'enabled')) {
    const { results } = await env.DB.prepare(
      'SELECT owner FROM holder_snapshots WHERE slug = ? AND day = ? AND excluded = 0 ORDER BY rank LIMIT ?',
    )
      .bind(p.slug, latest.d, top)
      .all<{ owner: string }>()
    for (const r of results) owners.set(r.owner, [...(owners.get(r.owner) ?? []), p.slug])
  }
  const today = day()
  await batchChunks(
    env,
    [...owners].map(([owner, slugs]) =>
      env.DB.prepare('INSERT OR IGNORE INTO helius_queue (day, owner, slugs) VALUES (?, ?, ?)').bind(today, owner, JSON.stringify(slugs)),
    ),
  )
  return owners.size
}

type Asset = {
  id: string
  interface: string
  content?: { metadata?: { symbol?: string; name?: string } }
  token_info?: { symbol?: string; balance?: number; decimals?: number; price_info?: { total_price?: number } }
}

export async function workQueue(env: Env, budget: Budget) {
  if (!env.HELIUS_API_KEY) return { processed: 0, left: 0 }
  const n = Math.max(0, budget.left - 2)
  const { results } = await env.DB.prepare('SELECT day, owner FROM helius_queue WHERE done = 0 ORDER BY day DESC LIMIT ?').bind(n).all<{ day: string; owner: string }>()
  for (const row of results) {
    const r = await getJson<{ result?: { items?: Asset[] } }>(budget, `https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAssetsByOwner',
        params: { ownerAddress: row.owner, page: 1, limit: 1000, displayOptions: { showFungible: true, showZeroBalance: false } },
      }),
    })
    const stmts = (r.result?.items ?? [])
      .filter((a) => a.interface === 'FungibleToken' || a.interface === 'FungibleAsset')
      .map((a) => {
        const ti = a.token_info ?? {}
        const amount = ti.balance != null && ti.decimals != null ? ti.balance / 10 ** ti.decimals : null
        return env.DB.prepare('INSERT OR REPLACE INTO wallet_tokens (day, owner, mint, symbol, amount, value_usd) VALUES (?, ?, ?, ?, ?, ?)').bind(
          row.day,
          row.owner,
          a.id,
          (ti.symbol ?? a.content?.metadata?.symbol ?? '').toUpperCase() || null,
          amount,
          ti.price_info?.total_price ?? null,
        )
      })
    stmts.push(env.DB.prepare('UPDATE helius_queue SET done = 1 WHERE day = ? AND owner = ?').bind(row.day, row.owner))
    await batchChunks(env, stmts)
  }
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM helius_queue WHERE done = 0').first<{ n: number }>()
  return { processed: results.length, left: left?.n ?? 0 }
}

/** What else the top holders of a project own, restricted to the watched list (and the top 10 overall for context) */
export async function crossHoldings(env: Env, slug: string) {
  const latest = await env.DB.prepare(
    `SELECT MAX(q.day) AS d FROM helius_queue q, json_each(q.slugs) j WHERE j.value = ? AND q.done = 1`,
  )
    .bind(slug)
    .first<{ d: string | null }>()
  if (!latest?.d) return null
  const scanned = await env.DB.prepare(`SELECT COUNT(*) AS n FROM helius_queue q, json_each(q.slugs) j WHERE j.value = ? AND q.day = ? AND q.done = 1`)
    .bind(slug, latest.d)
    .first<{ n: number }>()
  const { results } = await env.DB.prepare(
    `SELECT t.symbol, t.mint, COUNT(DISTINCT t.owner) AS holders, SUM(t.value_usd) AS value_usd,
            w.category, w.name, CASE WHEN w.symbol IS NULL THEN 0 ELSE 1 END AS watched
     FROM wallet_tokens t
     JOIN helius_queue q ON q.owner = t.owner AND q.day = t.day
     JOIN json_each(q.slugs) j ON j.value = ?
     LEFT JOIN watched_tokens w ON (w.mint IS NOT NULL AND w.mint = t.mint) OR (w.mint IS NULL AND w.symbol = t.symbol)
     WHERE t.day = ? AND t.symbol IS NOT NULL
     GROUP BY t.mint
     ORDER BY watched DESC, holders DESC
     LIMIT 40`,
  )
    .bind(slug, latest.d)
    .all()
  return { day: latest.d, scanned: scanned?.n ?? 0, tokens: results }
}
