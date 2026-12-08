import type { Env, Project } from '../env'
import { getCache, projects, putCache, setting } from '../lib'

type Row = { owner: string; balance: number | null; pct: number | null }

/**
 * Conviction score per project, never per wallet (no copy-trading surface).
 *
 * Long-term holder:
 *   - with ≥ N days of snapshots: present N days ago and still holding at least (100 − max reduction)% of that balance;
 *   - before that (bootstrap): an ICO participant who still holds the token today.
 * Quality holder (brief definition): a long-term holder who
 *   - kept the position through the first ≥2x peak above the ICO price, or
 *   - added to it while the price was in a drawdown (needs snapshot history).
 * Limit: one person with several wallets counts as several holders.
 */
export async function computeConviction(env: Env) {
  const holdDays = await setting(env, 'quality_hold_days', 30)
  const maxCut = (await setting(env, 'quality_max_reduction_pct', 20)) / 100
  const out: string[] = []
  for (const p of await projects(env, 'enabled')) {
    const res = await scoreProject(env, p, holdDays, maxCut)
    out.push(`${p.slug}: ${res == null ? 'n/a' : res.toFixed(1) + '%'}`)
  }
  return out
}

async function snapshot(env: Env, slug: string, d: string) {
  const { results } = await env.DB.prepare('SELECT owner, balance, pct FROM holder_snapshots WHERE slug = ? AND day = ? AND excluded = 0').bind(slug, d).all<Row>()
  return new Map(results.map((r) => [r.owner, r]))
}

async function scoreProject(env: Env, p: Project, holdDays: number, maxCut: number) {
  const days = (await env.DB.prepare('SELECT DISTINCT day FROM holder_snapshots WHERE slug = ? ORDER BY day').bind(p.slug).all<{ day: string }>()).results.map((r) => r.day)
  if (!days.length) return null
  const today = days[days.length - 1]
  const current = await snapshot(env, p.slug, today)
  const historyDays = Math.round((Date.parse(today) - Date.parse(days[0])) / 86400000)

  // Price path since launch, to know whether a ≥2x peak happened and when the drawdowns were
  const chart = (await getCache<[string, number | null, number | null, number | null, number | null][]>(env, `chartAll:${p.slug}`))?.value ?? []
  const prices = chart.filter((c) => c[1] != null).map((c) => ({ t: c[0], v: c[1] as number }))
  const ico = p.ico_price
  let peak: { t: string; v: number } | null = null
  for (const pt of prices) if (!peak || pt.v > peak.v) peak = pt
  const first2x = ico ? prices.find((pt) => pt.v >= 2 * ico) ?? null : null

  const icoWallets = new Set(
    (await env.DB.prepare('SELECT owner FROM ico_wallets WHERE slug = ?').bind(p.slug).all<{ owner: string }>()).results.map((r) => r.owner),
  )

  let method: 'snapshots' | 'ico-proxy'
  const longTerm = new Set<string>()
  if (historyDays >= holdDays) {
    method = 'snapshots'
    const target = Date.parse(today) - holdDays * 86400000
    const past = days.filter((d) => Date.parse(d) <= target).pop()!
    const before = await snapshot(env, p.slug, past)
    for (const [owner, row] of current) {
      const b = before.get(owner)
      if (b?.balance && row.balance != null && row.balance >= b.balance * (1 - maxCut)) longTerm.add(owner)
    }
  } else {
    method = 'ico-proxy'
    for (const owner of current.keys()) if (icoWallets.has(owner)) longTerm.add(owner)
  }

  // Quality: held through the first 2x (ICO wallets entered before it by construction; others must be seen before it)
  const quality = new Set<string>()
  if (first2x) {
    for (const owner of longTerm) {
      if (icoWallets.has(owner) || (days[0] < first2x.t.slice(0, 10) && method === 'snapshots')) quality.add(owner)
    }
  }
  // Quality: bought the dip — balance up between two snapshots while price sat ≥20% under its 30-day high
  let dipBuyers = 0
  if (days.length >= 2) {
    const prev = await snapshot(env, p.slug, days[days.length - 2])
    const last30 = prices.filter((pt) => Date.parse(pt.t) > Date.parse(today) - 30 * 86400000)
    const high30 = Math.max(...last30.map((x) => x.v), 0)
    const nowPrice = prices[prices.length - 1]?.v ?? null
    if (nowPrice && high30 && nowPrice <= high30 * 0.8) {
      for (const [owner, row] of current) {
        const b = prev.get(owner)
        if (b?.balance && row.balance && row.balance > b.balance * 1.05 && longTerm.has(owner)) {
          quality.add(owner)
          dipBuyers++
        }
      }
    }
  }

  // No ICO list and not enough history yet: the score is unknown, not zero
  const unknown = method === 'ico-proxy' && icoWallets.size === 0
  const ltPct = unknown ? null : [...longTerm].reduce((s, o) => s + (current.get(o)?.pct ?? 0), 0)
  const trackedPct = [...current.values()].reduce((s, r) => s + (r.pct ?? 0), 0)
  const prev30 = await env.DB.prepare('SELECT lt_supply_pct FROM conviction WHERE slug = ? AND day <= ? ORDER BY day DESC LIMIT 1')
    .bind(p.slug, new Date(Date.parse(today) - 30 * 86400000).toISOString().slice(0, 10))
    .first<{ lt_supply_pct: number | null }>()

  const detail = {
    historyDays,
    trackedHolders: current.size,
    trackedSupplyPct: Math.round(trackedPct * 10) / 10,
    icoWallets: icoWallets.size,
    icoStillHolding: [...current.keys()].filter((o) => icoWallets.has(o)).length,
    peakMultiple: ico && peak ? Math.round((peak.v / ico) * 100) / 100 : null,
    peakAt: peak?.t ?? null,
    first2xAt: first2x?.t ?? null,
    dipBuyers,
    trend30d: prev30?.lt_supply_pct != null && ltPct != null ? Math.round((ltPct - prev30.lt_supply_pct) * 10) / 10 : null,
  }

  await env.DB.prepare(
    `INSERT OR REPLACE INTO conviction (slug, day, lt_supply_pct, quality_holders, tracked_holders, method, detail) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(p.slug, today, ltPct == null ? null : Math.round(ltPct * 10) / 10, unknown ? null : quality.size, current.size, method, JSON.stringify(detail))
    .run()

  // Remember who the quality holders are (server-side only) to detect their exits tomorrow
  const prevQuality = (await getCache<Record<string, number>>(env, `quality:${p.slug}`))?.value ?? {}
  const exitCut = (await setting(env, 'alert_quality_exit_pct', 50)) / 100
  const exits = Object.entries(prevQuality).filter(([owner, bal]) => {
    const nowBal = current.get(owner)?.balance ?? 0
    return bal > 0 && nowBal < bal * (1 - exitCut)
  })
  await putCache(env, `quality:${p.slug}`, Object.fromEntries([...quality].map((o) => [o, current.get(o)?.balance ?? 0])))
  await putCache(env, `quality-exits:${p.slug}:${today}`, { count: exits.length, quality: quality.size })
  return ltPct
}

