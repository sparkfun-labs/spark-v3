import type { Env, Project } from '../env'
import { Budget, HttpError, batchChunks, day, getCache, getJson, hour, insertItems, now, num, putCache, setting } from '../lib'

const BASE = 'https://api.01resolved.com'

function get<T = any>(env: Env, budget: Budget, path: string) {
  return getJson<{ meta: any; data: T }>(budget, BASE + path, { headers: { 'x-api-key': env.RESOLVED_API_KEY } })
}

/** Returns null on 403/404 (endpoint not in plan, or no data for this project) instead of failing the task */
async function tryGet<T = any>(env: Env, budget: Budget, path: string) {
  try {
    return await get<T>(env, budget, path)
  } catch (e) {
    if (e instanceof HttpError && (e.status === 403 || e.status === 404 || e.status === 400)) return null
    throw e
  }
}

/* ---------- Catalog: every ownership coin 01Resolved tracks ---------- */

export async function syncCatalog(env: Env, budget: Budget) {
  const list = await get<any[]>(env, budget, '/v1/global-dashboard/projects?limit=200')
  const known = new Set((await env.DB.prepare('SELECT slug FROM projects').all<{ slug: string }>()).results.map((r) => r.slug))

  for (const p of list.data) {
    const slug = p.organizationSlug as string
    if (known.has(slug)) {
      await env.DB.prepare('UPDATE projects SET image = COALESCE(image, ?) WHERE slug = ?').bind(p.organizationImageUrl ?? null, slug).run()
      continue
    }
    // Only projects with a token are useful to an investor; DAOs without one are skipped for good
    if (await getCache(env, `nomint:${slug}`)) continue
    if (budget.left < 3) return { done: false }
    const m = await tryGet(env, budget, `/v1/project-overview/market-metrics?slug=${encodeURIComponent(slug)}`)
    if (!m?.data?.baseMint) {
      await putCache(env, `nomint:${slug}`, true)
      continue
    }
    await env.DB.prepare(
      `INSERT OR IGNORE INTO projects (slug, name, ticker, mint, image, search_terms, tier, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'later', 0, ?)`,
    )
      .bind(slug, p.organizationName ?? slug, m.data.tokenSymbol ?? null, m.data.baseMint, p.organizationImageUrl ?? null, JSON.stringify([p.organizationName ?? slug, m.data.baseMint]), now())
      .run()
  }
  // Liquidated / wound-down projects stay readable but leave the active lists
  const graveyard = await tryGet<any[]>(env, budget, '/v1/global-dashboard/graveyard-launches?limit=100')
  for (const g of graveyard?.data ?? []) {
    if (g.baseMint) await env.DB.prepare(`UPDATE projects SET status = 'wound_down', enabled = 0 WHERE mint = ?`).bind(g.baseMint).run()
  }
  return { done: true }
}

/* ---------- Hourly: price, NAV, treasury, holders count ---------- */

export async function collectMetrics(env: Env, budget: Budget, p: Project) {
  const s = encodeURIComponent(p.slug)
  const [m, t, h] = await Promise.all([
    tryGet(env, budget, `/v1/project-overview/market-metrics?slug=${s}`),
    tryGet(env, budget, `/v1/dao/treasury/overview?slug=${s}`),
    p.mint ? tryGet(env, budget, `/v1/project-overview/token-holders?baseMint=${p.mint}&limit=1`) : Promise.resolve(null),
  ])
  const md = m?.data ?? {}
  const td = t?.data ?? {}
  const hv = h?.meta?.holderView ?? {}

  await env.DB.prepare(
    `INSERT OR REPLACE INTO metrics (slug, ts, price, change24h, change7d, mcap, fdv, liquidity, volume24h, nav, nav_as, premium_pct,
      monthly_allowance, allowance_drawn, allowance_remaining, allowance_renews_at, runway_min, runway_max, holders, top5_pct, ico_return_pct)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      p.slug,
      hour(),
      num(md.tokenPrice),
      num(md.priceChange24h?.pct),
      num(md.priceChange7d?.pct),
      num(md.marketCap?.usd),
      num(md.fdv?.usd),
      num(md.liquidity?.usd),
      num(md.volume24h?.usd),
      num(td.nav ?? md.nav?.usd),
      num(td.navPerAdjustedShare ?? md.nav?.navPerAdjustedSupplyUsd),
      num(td.spotPremiumDiscountToNav ?? md.discount?.pct),
      num(td.monthlyAllowance),
      num(td.allowance?.drawnUsd),
      num(td.allowance?.remainingUsd),
      td.allowance?.nextRenewalAt ?? null,
      num(td.monthsOfRunway?.min),
      num(td.monthsOfRunway?.max),
      num(hv.totalHolders ?? h?.meta?.totalItems),
      num(hv.top5Percentage),
      num(md.icoReturn?.pct),
    )
    .run()

  // No treasury data at all: a DAO tracked for its decision markets only
  const kind = td.nav == null && td.monthlyAllowance == null && md.nav?.usd == null ? 'dao' : 'ownership'
  if (kind !== p.kind) await env.DB.prepare('UPDATE projects SET kind = ? WHERE slug = ?').bind(kind, p.slug).run()

  if (md.icoReturn?.icoPrice && p.ico_price == null) {
    await env.DB.prepare('UPDATE projects SET ico_price = ? WHERE slug = ?').bind(num(md.icoReturn.icoPrice), p.slug).run()
  }
}

/* ---------- Hourly: decision markets ---------- */

export async function collectProposals(env: Env, budget: Budget, p: Project) {
  const r = await tryGet<any[]>(env, budget, `/v1/proposal?slug=${encodeURIComponent(p.slug)}&limit=10`)
  if (!r?.data?.length) return
  const existing = new Map(
    (await env.DB.prepare('SELECT pubkey, status FROM proposals WHERE slug = ?').bind(p.slug).all<{ pubkey: string; status: string }>()).results.map((x) => [x.pubkey, x.status]),
  )
  const items = []
  const stmts = []
  for (const x of r.data) {
    stmts.push(
      env.DB.prepare(
        `INSERT OR REPLACE INTO proposals (pubkey, slug, title, status, result, created_at, ends_at, volume, traders, spread, threshold, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        x.publicKey,
        p.slug,
        x.title ?? null,
        x.status ?? null,
        x.result ?? null,
        x.creationDate ?? null,
        x.endDate ?? null,
        num(x.totalTradeVolume),
        num(x.totalUniqueTraders),
        num(x.passAndFailTWAPSpread),
        num(x.twapThreshold),
        now(),
      ),
    )
    // The onchain proposal account is the one link guaranteed to resolve
    const url = `https://solscan.io/account/${x.publicKey}`
    const before = existing.get(x.publicKey)
    if (!before) {
      items.push({ id: `resolved:proposal:${x.publicKey}`, slug: p.slug, source: 'resolved' as const, kind: 'proposal', author: '01Resolved', url, text: `Governance proposal: ${x.title}`, ts: x.creationDate ?? now(), meta: { status: x.status, ends: x.endDate } })
    }
    if (before && before !== 'resolved' && x.status === 'resolved') {
      const outcome = x.result === 'approved' ? 'passed' : x.result === 'rejected' ? 'failed' : x.result
      items.push({ id: `resolved:result:${x.publicKey}`, slug: p.slug, source: 'resolved' as const, kind: 'proposal', author: '01Resolved', url, text: `Proposal ${outcome}: ${x.title}`, ts: x.endDate ?? now(), meta: { result: x.result } })
    }
  }
  await env.DB.batch(stmts)
  await insertItems(env, items)
}

/* ---------- Daily: everything the project page and the report need ---------- */

const DAILY: [string, (p: Project) => string | null][] = [
  ['ico', (p) => `/v1/project-overview/ico-details?slug=${p.slug}`],
  ['tranches', (p) => `/v1/project-overview/tranche-ladder?slug=${p.slug}`],
  ['package', (p) => `/v1/project-overview/performance-package?slug=${p.slug}`],
  ['unlocks', (p) => `/v1/project-overview/unlock-schedule?slug=${p.slug}`],
  ['distribution', (p) => `/v1/project-overview/token-distribution?slug=${p.slug}`],
  ['revenues', (p) => `/v1/dao/revenues?slug=${p.slug}`],
  ['expenses', (p) => `/v1/dao/expenses?slug=${p.slug}`],
  ['treasury', (p) => `/v1/dao/treasury?slug=${p.slug}`],
  ['overview', (p) => `/v1/project-overview?slug=${p.slug}`],
  ['growth', (p) => `/v1/growth-feed?slug=${p.slug}`],
  ['chart', (p) => `/v1/dao/treasury/nav-as-chart?slug=${p.slug}&range=3M`],
  ['chartAll', (p) => `/v1/dao/treasury/nav-as-chart?slug=${p.slug}&range=ALL`],
]

export async function collectDaily(env: Env, budget: Budget, p: Project) {
  const results = await Promise.all(DAILY.map(([, path]) => tryGet(env, budget, path(p)!.replace(p.slug, encodeURIComponent(p.slug)))))
  for (let i = 0; i < DAILY.length; i++) {
    const key = DAILY[i][0]
    let data = results[i]?.data ?? null
    if (data == null) continue
    if (key === 'chart' || key === 'chartAll') {
      // Keep the series compact: [timestamp, price, NAV/AS, premium %, treasury USD]
      data = (data.historical ?? []).map((h: any) => [h.timestamp, num(h.tokenPrice), num(h.navAs), num(h.premiumDiscountPct ?? h.discountPremium), num(h.treasuryValueUsd)])
    }
    if (key === 'unlocks') data = (data.scheduleData ?? []).filter((_: any, j: number, a: any[]) => j % 3 === 0 || j === a.length - 1)
    await putCache(env, `${key}:${p.slug}`, data)
  }
  const ov = results[DAILY.findIndex(([k]) => k === 'overview')]?.data
  const ico = results[0]?.data
  await env.DB.prepare(
    `UPDATE projects SET tagline = COALESCE(?, tagline), description = COALESCE(?, description), ico_price = COALESCE(?, ico_price),
      ico_started_at = COALESCE(?, ico_started_at), ticker = COALESCE(ticker, ?), updated_at = ? WHERE slug = ?`,
  )
    .bind(
      ov?.projectSubDescription ?? null,
      ov?.projectDescription ?? null,
      num(ov?.icoPrice ?? ico?.icoPrice),
      ico?.unixTimestampStarted ? new Date(ico.unixTimestampStarted * 1000).toISOString() : null,
      ov?.tokenSymbol ?? null,
      now(),
      p.slug,
    )
    .run()
}

/* ---------- Daily: holder snapshot (the base of the conviction score) ---------- */

export async function snapshotHolders(env: Env, budget: Budget, p: Project) {
  if (!p.mint) return
  const size = await setting(env, 'holders_snapshot_size', 1000)
  const pages = Math.max(1, Math.ceil(size / 500))
  const today = day()
  const stmts: D1PreparedStatement[] = []
  for (let page = 1; page <= pages; page++) {
    const r = await get<any[]>(env, budget, `/v1/project-overview/token-holders?baseMint=${p.mint}&limit=500&page=${page}`)
    for (const h of r.data) {
      stmts.push(
        env.DB.prepare(
          'INSERT OR REPLACE INTO holder_snapshots (slug, day, owner, balance, rank, pct, label, excluded) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(p.slug, today, h.owner, num(h.balance), num(h.rank), num(h.percentageOfAdjustedSupply ?? h.percentageOfTotalSupply), h.label ?? null, h.isExcluded ? 1 : 0),
      )
    }
    if (page >= (r.meta?.totalPages ?? 1)) break
  }
  await batchChunks(env, stmts)
}

/* ---------- Weekly: who took part in the ICO ---------- */

export async function syncIcoWallets(env: Env, budget: Budget, p: Project) {
  const stmts: D1PreparedStatement[] = []
  for (let page = 1; page <= 20; page++) {
    const r = await tryGet<any[]>(env, budget, `/v1/project-overview/ico-contributor/investors?slug=${encodeURIComponent(p.slug)}&limit=500&page=${page}`)
    if (!r?.data?.length) break
    for (const w of r.data) {
      stmts.push(
        env.DB.prepare('INSERT OR REPLACE INTO ico_wallets (slug, owner, first_at, orgs) VALUES (?, ?, ?, ?)').bind(p.slug, w.funderAddr, w.firstContributionAt ?? null, JSON.stringify(w.organizations ?? [])),
      )
    }
    if (page >= (r.meta?.totalPages ?? 1)) break
  }
  await batchChunks(env, stmts)
}

/* ---------- Wallet lookup for the "follow what I hold" flow ---------- */

/** Below this value a balance is dust and the coin is not counted as held */
export const MIN_HOLDING_USD = 1

/**
 * Ownership coins a wallet holds now. The endpoint also lists coins held in the past
 * with a zero balance, and can repeat a coin: keep positive balances worth at least
 * MIN_HOLDING_USD, one row per coin.
 */
export async function walletHoldings(env: Env, wallet: string) {
  const budget = new Budget(3)
  const r = await tryGet<any[]>(env, budget, `/v1/trading-activity/special-wallet/holdings?walletPublicKey=${encodeURIComponent(wallet)}&limit=100`)
  if (!r) return []
  const bySlug = new Map<string, { slug: string; balance: number; value: number | null; symbol: string | null }>()
  for (const h of r.data ?? []) {
    const balance = num(h.balance) ?? 0
    const value = num(h.value)
    if (!h.projectSlug || balance <= 0) continue
    const cur = bySlug.get(h.projectSlug)
    if (cur) {
      cur.balance += balance
      cur.value = cur.value != null || value != null ? (cur.value ?? 0) + (value ?? 0) : null
    } else bySlug.set(h.projectSlug, { slug: h.projectSlug, balance, value, symbol: h.tokenSymbol ?? h.symbol ?? null })
  }
  return [...bySlug.values()].filter((h) => h.value == null || h.value >= MIN_HOLDING_USD).sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
}
