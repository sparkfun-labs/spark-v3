import type { Env, Project } from '../env'
import { getCache, json } from '../lib'
import { crossHoldings } from '../sources/helius'

/**
 * A fact is one verifiable statement with its source. The summariser may only
 * write sentences that cite fact ids; anything uncited is dropped.
 */
export type Fact = {
  id: string
  kind: string
  theme: string
  text: string
  url: string | null
  source: string
  ts: string | null
  score: number
  critical?: boolean
  /** A ready-made news card, used when no LLM is available */
  card?: { title: string; bullets: string[] }
}

const short = (t: string, n: number) => {
  t = t.trim()
  if (t.length <= n) return t
  const cut = t.slice(0, n - 1)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n * 0.6)).replace(/[\s,;:.\-–]+$/, '') + '…'
}
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** Headline + bullets from a free-text post: first sentence as title, next ones as bullets */
function cardFromText(text: string, extra: string[] = []) {
  const clean = text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .replace(/^(@\w+\s*)+/, '')
  const sentences = clean
    .split(/(?<=[.!?])\s+|\s*\n+\s*/)
    .map((x) => x.trim())
    .filter((x) => x.length > 3)
  const first = sentences[0] ?? clean
  const title = short(first.charAt(0).toUpperCase() + first.slice(1), 80)
  const bullets = sentences.slice(1, 3).map((x) => short(x, 110))
  return { title, bullets: [...bullets, ...extra].slice(0, 3) }
}

export type ProjectData = {
  slug: string
  name: string
  ticker: string | null
  price: number | null
  priceChange7d: number | null
  premium: number | null
  premium7dAgo: number | null
  nav: number | null
  navAs: number | null
  runwayMin: number | null
  runwayMax: number | null
  allowance: number | null
  holders: number | null
  holders7dAgo: number | null
  conviction: number | null
  convictionTrend30d: number | null
  convictionMethod: string | null
  qualityHolders: number | null
}

export type Upcoming = { slug: string; date: string | null; text: string; url: string | null; sourceId: string }

const usd = (v: number | null) => (v == null ? 'data not available' : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${v.toFixed(2)}`)
const pct = (v: number | null) => (v == null ? 'data not available' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`)
const price = (v: number | null) => (v == null ? 'data not available' : v >= 1 ? `$${v.toFixed(2)}` : `$${v.toPrecision(3)}`)

export async function gatherFacts(env: Env, p: Project, start: string, end: string) {
  const facts: Fact[] = []
  const upcoming: Upcoming[] = []
  const add = (f: Omit<Fact, 'score'> & { score?: number }) => facts.push({ score: 0.7, ...f })

  // Financial data (01Resolved)
  const latest = await env.DB.prepare('SELECT * FROM metrics WHERE slug = ? AND ts <= ? ORDER BY ts DESC LIMIT 1').bind(p.slug, end).first<any>()
  const before = await env.DB.prepare('SELECT * FROM metrics WHERE slug = ? AND ts <= ? ORDER BY ts DESC LIMIT 1').bind(p.slug, start).first<any>()
  const oldest = before ?? (await env.DB.prepare('SELECT * FROM metrics WHERE slug = ? ORDER BY ts ASC LIMIT 1').bind(p.slug).first<any>())
  const conv = await env.DB.prepare('SELECT * FROM conviction WHERE slug = ? ORDER BY day DESC LIMIT 1').bind(p.slug).first<any>()
  const convDetail = json<any>(conv?.detail, {})

  const data: ProjectData = {
    slug: p.slug,
    name: p.name,
    ticker: p.ticker,
    price: latest?.price ?? null,
    priceChange7d: latest?.change7d ?? null,
    premium: latest?.premium_pct ?? null,
    premium7dAgo: oldest && oldest.ts !== latest?.ts ? oldest.premium_pct : null,
    nav: latest?.nav ?? null,
    navAs: latest?.nav_as ?? null,
    runwayMin: latest?.runway_min ?? null,
    runwayMax: latest?.runway_max ?? null,
    allowance: latest?.monthly_allowance ?? null,
    holders: latest?.holders ?? null,
    holders7dAgo: oldest && oldest.ts !== latest?.ts ? oldest.holders : null,
    conviction: conv?.lt_supply_pct ?? null,
    convictionTrend30d: convDetail.trend30d ?? null,
    convictionMethod: conv?.method ?? null,
    qualityHolders: conv?.quality_holders ?? null,
  }

  if (latest) {
    add({ id: 'm.price', kind: 'metric', theme: 'treasury', source: '01Resolved', url: null, ts: latest.ts, text: `Price ${price(latest.price)}, ${pct(latest.change7d)} over 7 days.` })
    add({
      id: 'm.nav',
      kind: 'metric',
      theme: 'treasury',
      source: '01Resolved',
      url: null,
      ts: latest.ts,
      text: `NAV (treasury excluding the project's own token) ${usd(latest.nav)}, i.e. ${price(latest.nav_as)} per token. Price premium/discount to NAV: ${pct(latest.premium_pct)}${data.premium7dAgo != null ? ` (${pct(data.premium7dAgo)} at the start of the period)` : ''}.`,
    })
    add({
      id: 'm.runway',
      kind: 'metric',
      theme: 'treasury',
      source: '01Resolved',
      url: null,
      ts: latest.ts,
      text: `Monthly allowance ${usd(latest.monthly_allowance)} (drawn this month: ${usd(latest.allowance_drawn)}). Runway ${latest.runway_min != null ? `${latest.runway_min.toFixed(1)} to ${latest.runway_max?.toFixed(1)} months` : 'data not available'}.`,
    })
    add({
      id: 'm.holders',
      kind: 'metric',
      theme: 'community',
      source: '01Resolved',
      url: null,
      ts: latest.ts,
      text: `${latest.holders != null ? `${latest.holders} holders` : 'Holder count: data not available'}${data.holders7dAgo != null && latest.holders != null ? ` (${latest.holders - data.holders7dAgo >= 0 ? '+' : ''}${latest.holders - data.holders7dAgo} over the period)` : ''}. Top 5: ${latest.top5_pct != null ? latest.top5_pct.toFixed(1) + '% of supply' : 'data not available'}.`,
    })
    if (latest.allowance_renews_at) {
      upcoming.push({ slug: p.slug, date: latest.allowance_renews_at, text: `Monthly allowance renewal (${usd(latest.monthly_allowance)})`, url: null, sourceId: 'm.runway' })
    }
  }
  if (conv) {
    add({
      id: 'c.conviction',
      kind: 'metric',
      theme: 'community',
      source: 'Spark (snapshots 01Resolved)',
      url: null,
      ts: conv.day,
      text: `Conviction: ${conv.lt_supply_pct != null ? `${conv.lt_supply_pct.toFixed(1)}%` : 'data not available'} of non-protocol supply held by long-term holders${convDetail.trend30d != null ? `, ${pct(convDetail.trend30d)} over 30 days` : ' (trend available after 30 days of snapshots)'}. ${conv.quality_holders} quality holders.${conv.method === 'ico-proxy' ? ' Interim method: ICO participants who still hold the token.' : ''}`,
    })
  }

  // Revenue: say so explicitly when it is not published
  const rev = (await getCache<any[]>(env, `revenues:${p.slug}`))?.value?.filter((r) => Number(r.revenue) > 0)
  add({
    id: 'm.revenue',
    kind: 'metric',
    theme: 'product',
    source: '01Resolved',
    url: null,
    ts: null,
    score: 0.4,
    text: rev?.length ? `Revenue for the latest published month: ${usd(Number(rev[rev.length - 1].revenue))}.` : 'Revenue: data not available (no revenue published on 01Resolved).',
  })

  // Governance
  const props = await env.DB.prepare(
    `SELECT * FROM proposals WHERE slug = ? AND (status = 'live' OR (ends_at BETWEEN ? AND ?) OR (created_at BETWEEN ? AND ?)) ORDER BY created_at DESC LIMIT 6`,
  )
    .bind(p.slug, start, end, start, end)
    .all<any>()
  for (const x of props.results) {
    const id = `p.${x.pubkey.slice(0, 8)}`
    const url = `https://solscan.io/account/${x.pubkey}`
    const status = x.status === 'live' ? 'live' : x.result === 'approved' ? 'passed' : x.result === 'rejected' ? 'failed' : x.status
    add({
      id,
      kind: 'proposal',
      theme: 'governance',
      source: 'Governance · MetaDAO futarchy',
      url,
      ts: x.status === 'live' ? x.created_at : (x.ends_at ?? x.created_at),
      score: 0.9,
      text: `Proposal "${x.title}": ${status}. Volume ${usd(x.volume)}, ${x.traders ?? '?'} traders.`,
      card: {
        title: short(`${x.status === 'live' ? 'Vote open' : `Proposal ${status}`}: ${x.title}`, 80),
        bullets: [
          x.status === 'live' ? `Decision market closes ${x.ends_at ? x.ends_at.slice(0, 10) : '(date not available)'}` : `Outcome: ${status}`,
          `${x.traders ?? 'Unknown number of'} traders, ${usd(x.volume)} volume`,
        ],
      },
    })
    if (x.status === 'live' && x.ends_at) upcoming.push({ slug: p.slug, date: x.ends_at, text: `Vote closes on "${x.title}"`, url, sourceId: id })
  }

  // Team performance package: next tranche and cliff
  const tranches = (await getCache<any[]>(env, `tranches:${p.slug}`))?.value
  const next = tranches?.find((t) => t.state !== 'unlocked')
  const cliffDate: string | null = next?.cliff?.date ?? (next?.cliff?.timestamp ? new Date(next.cliff.timestamp * 1000).toISOString() : null)
  if (next) {
    const id = 't.next'
    add({
      id,
      kind: 'metric',
      theme: 'team',
      source: '01Resolved',
      url: null,
      ts: null,
      score: 0.5,
      text: `Next team tranche: ${next.multiplier}x the ICO price, i.e. ${price(Number(next.priceThreshold))} (${Number(next.tokens).toLocaleString('en-US')} tokens)${cliffDate ? `, not before ${cliffDate.slice(0, 10)}` : ''}.`,
    })
    if (cliffDate && !next.cliff?.passed && Date.parse(cliffDate) - Date.parse(end) < 45 * 86400000) {
      upcoming.push({ slug: p.slug, date: cliffDate, text: `Team cliff ends (${next.multiplier}x tranche)`, url: null, sourceId: id })
    }
  }

  // Collected feeds: the highest-scored kept items of the period
  const items = await env.DB.prepare(
    `SELECT * FROM items WHERE slug = ? AND processed = 1 AND noise IS NULL AND ts BETWEEN ? AND ? AND source != 'resolved'
     ORDER BY critical DESC, score DESC, ts DESC LIMIT 30`,
  )
    .bind(p.slug, start, end)
    .all<any>()
  for (const i of items.results) {
    const label = i.source.startsWith('x_') ? `X · @${i.author}` : i.source === 'telegram' ? `Telegram · ${i.author ?? p.name}` : 'X · Grok summary'
    const meta = json<any>(i.meta, {})
    const text = i.source === 'grok' ? `On X (${meta.sentiment ?? 'sentiment not available'}): ${i.text} ${(meta.concerns ?? []).length ? `Concerns: ${meta.concerns.join('; ')}.` : ''}` : (i.text ?? '').replace(/\s+/g, ' ').slice(0, 400)
    const engagement = i.source.startsWith('x_') ? [`${plural(meta.likes ?? 0, 'like')} · ${plural(meta.retweets ?? 0, 'repost')} · ${plural(meta.replies ?? 0, 'reply', 'replies')}`] : []
    const card =
      i.source === 'grok'
        ? { title: short(`On X: ${meta.sentiment ?? 'mixed'} sentiment`, 80), bullets: [short(i.text ?? '', 110), ...(meta.concerns ?? []).slice(0, 2).map((c: string) => short(c, 110))] }
        : cardFromText(i.text ?? '', engagement)
    add({ id: `i.${i.id}`, kind: i.source, theme: i.theme ?? 'community', source: label, url: i.url, ts: i.ts, score: i.score ?? 0.3, text, critical: !!i.critical, card })
  }

  // What the largest holders also hold (Helius)
  const cross = await crossHoldings(env, p.slug)
  const watched = (cross?.tokens ?? []).filter((t: any) => t.watched && t.holders > 0)
  if (cross && cross.scanned > 0) {
    add({
      id: 'h.cross',
      kind: 'onchain',
      theme: 'community',
      source: 'Helius',
      url: null,
      ts: cross.day,
      score: 0.35,
      text: watched.length
        ? `Among the ${cross.scanned} largest holders analysed: ${watched.slice(0, 5).map((t: any) => `${t.holders} ${t.holders === 1 ? 'holds' : 'hold'} ${t.symbol}`).join(', ')}.`
        : `Among the ${cross.scanned} largest holders analysed, none holds a token from the watch list.`,
    })
  }

  return { data, facts, upcoming }
}
