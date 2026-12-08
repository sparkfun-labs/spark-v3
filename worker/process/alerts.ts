import type { Env } from '../env'
import { day, getCache, isoWeek, now, projects, setting } from '../lib'

type Alert = { id: string; slug: string; kind: string; severity: 'critical' | 'important'; title: string; body: string; url: string | null; ts: string }

const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`

/**
 * Immediate alerts: only events that can change a hold/sell decision.
 * Everything else goes to the app and the weekly report. Ids are deterministic,
 * so re-running the check never sends the same alert twice.
 */
export async function checkAlerts(env: Env) {
  const T = {
    treasuryMove: await setting(env, 'alert_treasury_move_pct', 10),
    premiumBelow: await setting(env, 'alert_premium_below_pct', 0),
    premiumDrop: await setting(env, 'alert_premium_drop_pts', 50),
    convictionDrop: await setting(env, 'alert_conviction_drop_pts', 5),
  }
  const alerts: Alert[] = []
  const today = day()

  for (const p of await projects(env, 'catalog')) {
    const name = p.ticker ? `${p.name} ($${p.ticker})` : p.name

    // 1. Governance proposal open
    const live = await env.DB.prepare(`SELECT * FROM proposals WHERE slug = ? AND status = 'live'`).bind(p.slug).all<any>()
    for (const x of live.results) {
      const ends = x.ends_at ? new Date(x.ends_at).toLocaleString('en-US', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC' : 'date not available'
      alerts.push({
        id: `proposal:${x.pubkey}`,
        slug: p.slug,
        kind: 'governance',
        severity: 'important',
        title: `${name}: governance proposal open`,
        body: `"${x.title}". The decision market closes on ${ends}.`,
        url: `https://solscan.io/account/${x.pubkey}`,
        ts: x.created_at ?? now(),
      })
    }

    const latest = await env.DB.prepare('SELECT * FROM metrics WHERE slug = ? ORDER BY ts DESC LIMIT 1').bind(p.slug).first<any>()
    if (!latest) continue
    const dayAgo = await env.DB.prepare('SELECT * FROM metrics WHERE slug = ? AND ts <= ? ORDER BY ts DESC LIMIT 1')
      .bind(p.slug, new Date(Date.parse(latest.ts) - 24 * 3600000).toISOString())
      .first<any>()
    const weekAgo = await env.DB.prepare('SELECT * FROM metrics WHERE slug = ? AND ts <= ? ORDER BY ts DESC LIMIT 1')
      .bind(p.slug, new Date(Date.parse(latest.ts) - 7 * 24 * 3600000).toISOString())
      .first<any>()

    // 2. Large treasury movement (NAV = non-native treasury value)
    if (latest.nav != null && dayAgo?.nav) {
      const move = ((latest.nav - dayAgo.nav) / dayAgo.nav) * 100
      if (Math.abs(move) >= T.treasuryMove) {
        alerts.push({
          id: `treasury:${p.slug}:${today}`,
          slug: p.slug,
          kind: 'treasury',
          severity: move < 0 ? 'critical' : 'important',
          title: `${name}: treasury ${pct(move)} in 24h`,
          body: `Net treasury value (excluding the project's own token) went from ${usd(dayAgo.nav)} to ${usd(latest.nav)}. Monthly allowance: ${latest.monthly_allowance != null ? usd(latest.monthly_allowance) : 'data not available'}.`,
          url: null,
          ts: latest.ts,
        })
      }
    }

    // 3. Price crosses below NAV, or the premium collapses
    if (latest.premium_pct != null && dayAgo?.premium_pct != null && latest.premium_pct < T.premiumBelow && dayAgo.premium_pct >= T.premiumBelow) {
      alerts.push({
        id: `premium-below:${p.slug}:${today}`,
        slug: p.slug,
        kind: 'valuation',
        severity: 'important',
        title: `${name} drops below its NAV`,
        body: `The price (${price(latest.price)}) is now ${pct(latest.premium_pct)} versus NAV per token (${price(latest.nav_as)}).`,
        url: null,
        ts: latest.ts,
      })
    }
    if (latest.premium_pct != null && weekAgo?.premium_pct != null && weekAgo.premium_pct - latest.premium_pct >= T.premiumDrop) {
      alerts.push({
        id: `premium-drop:${p.slug}:${isoWeek()}`,
        slug: p.slug,
        kind: 'valuation',
        severity: 'important',
        title: `${name}: premium over NAV is shrinking`,
        body: `Premium/discount at ${pct(latest.premium_pct)}, versus ${pct(weekAgo.premium_pct)} 7 days ago.`,
        url: null,
        ts: latest.ts,
      })
    }

    if (!p.enabled) continue

    // 4. Conviction drop and quality holder exits
    const conv = await env.DB.prepare('SELECT * FROM conviction WHERE slug = ? ORDER BY day DESC LIMIT 1').bind(p.slug).first<any>()
    const convPrev = conv
      ? await env.DB.prepare('SELECT * FROM conviction WHERE slug = ? AND day <= ? ORDER BY day DESC LIMIT 1')
          .bind(p.slug, new Date(Date.parse(conv.day) - 7 * 86400000).toISOString().slice(0, 10))
          .first<any>()
      : null
    if (conv?.lt_supply_pct != null && convPrev?.lt_supply_pct != null && convPrev.lt_supply_pct - conv.lt_supply_pct >= T.convictionDrop) {
      alerts.push({
        id: `conviction:${p.slug}:${conv.day}`,
        slug: p.slug,
        kind: 'holders',
        severity: 'important',
        title: `${name}: sharp drop in conviction score`,
        body: `${conv.lt_supply_pct.toFixed(1)}% of supply held by long-term holders, versus ${convPrev.lt_supply_pct.toFixed(1)}% 7 days ago.`,
        url: null,
        ts: now(),
      })
    }
    const exits = (await getCache<{ count: number; quality: number }>(env, `quality-exits:${p.slug}:${today}`))?.value
    if (exits && exits.count > 0) {
      alerts.push({
        id: `quality-exit:${p.slug}:${today}`,
        slug: p.slug,
        kind: 'holders',
        severity: 'important',
        title: `${name}: ${exits.count === 1 ? 'a quality holder' : `${exits.count} quality holders`} sharply cut ${exits.count === 1 ? 'their position' : 'their positions'}`,
        body: `Of ${exits.quality} tracked quality holders, ${exits.count} sold more than half of their position since yesterday.`,
        url: null,
        ts: now(),
      })
    }
  }

  // 5. Critical events found in the feeds (exploit, founder leaving, shutdown…)
  const crit = await env.DB.prepare(
    `SELECT i.*, p.name, p.ticker FROM items i JOIN projects p ON p.slug = i.slug
     WHERE i.critical = 1 AND i.noise IS NULL AND i.ts > ? ORDER BY i.ts DESC LIMIT 20`,
  )
    .bind(new Date(Date.now() - 48 * 3600000).toISOString())
    .all<any>()
  for (const i of crit.results) {
    alerts.push({
      id: `critical:${i.id}`,
      slug: i.slug,
      kind: 'critical',
      severity: 'critical',
      title: `${i.ticker ? `$${i.ticker}` : i.name}: event to check`,
      body: (i.text ?? '').slice(0, 280),
      url: i.url,
      ts: i.ts,
    })
  }

  if (!alerts.length) return 0
  const stmt = env.DB.prepare('INSERT OR IGNORE INTO alerts (id, slug, kind, severity, title, body, url, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  const res = await env.DB.batch(alerts.map((a) => stmt.bind(a.id, a.slug, a.kind, a.severity, a.title, a.body, a.url, a.ts)))
  return res.reduce((n, r) => n + (r.meta.changes ?? 0), 0)
}

function usd(v: number) {
  const a = Math.abs(v)
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`
  return `$${v.toFixed(0)}`
}
function price(v: number | null) {
  if (v == null) return 'data not available'
  return v >= 1 ? `$${v.toFixed(2)}` : `$${v.toPrecision(3)}`
}
