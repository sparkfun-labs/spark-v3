import type { Coin } from '../data/coins'

/* ---------- Formatting ---------- */

export function fmtPrice(p: number) {
  if (!isFinite(p)) return '—'
  if (p >= 1) return `$${p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return `$${Number(p.toPrecision(3)).toString()}`
}

export function fmtUsd(n: number, digits = 1) {
  const a = Math.abs(n)
  const s = n < 0 ? '-' : ''
  if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)}T`
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(1)}B`
  if (a >= 1_000_000) return `${s}$${(a / 1_000_000).toFixed(digits)}M`
  if (a >= 10_000) return `${s}$${(a / 1000).toFixed(digits)}K`
  return `${s}$${a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export const fmtNum = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${(n / 1000).toFixed(1)}K` : Math.round(n).toLocaleString('en-US')

export const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`
export const fmtX = (n: number) => `${n.toFixed(n >= 10 ? 1 : 2)}x`
export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

/* ---------- Fundamentals ---------- */

export function fundamentals(c: Coin) {
  const mcap = c.price * c.supply
  const navPerToken = c.treasury / c.supply
  const pNav = navPerToken > 0 ? c.price / navPerToken : Infinity
  const sinceIco = c.price / c.icoPrice
  const months = Math.max(0, (Date.now() - Date.parse(c.launchedAt)) / (30.44 * 864e5))
  const runway = c.monthlyBudget > 0 ? c.treasury / c.monthlyBudget : Infinity
  const spent = c.accepted > 0 ? Math.max(0, 1 - c.treasury / c.accepted) : 0
  const checkup = new Date(Date.parse(c.launchedAt) + 3 * 30.44 * 864e5)
  return { mcap, navPerToken, pNav, sinceIco, months, runway, spent, checkup }
}

/* ---------- Deterministic pseudo-market (until price history is read on-chain) ---------- */

function seedOf(s: string) {
  let h = 1779033703 ^ s.length
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return h >>> 0
}

export function rng(seed: string) {
  let a = seedOf(seed)
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r())

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number }

const STEP = 15 * 60 * 1000
const cache = new Map<string, Candle[]>()

/** 15-minute candles from the raise close to now, starting at the ICO price and ending at the last price. */
export function series(c: Coin): Candle[] {
  const key = `${c.slug}:${c.price.toPrecision(5)}`
  if (cache.has(key)) return cache.get(key)!
  const r = rng(c.slug)
  const now = Math.floor(Date.now() / STEP) * STEP
  const major = c.kind === 'major'
  const start = major ? now - 180 * 864e5 : Date.parse(c.raiseEndsAt ?? c.launchedAt)
  const n = Math.max(200, Math.floor((now - start) / STEP))

  if (c.status !== 'trading') {
    cache.set(key, [])
    return []
  }

  // Brownian bridge in log space from ICO to the last price, plus an early bump up to the ATH
  const w: number[] = [0]
  const vol = major ? 0.0042 : 0.011
  for (let i = 1; i <= n; i++) w.push(w[i - 1] + gauss(r) * vol)
  const a = Math.log(c.refPrice ?? c.icoPrice)
  const b = Math.log(c.price)
  const base = w.map((x, i) => a + (i / n) * (b - a) + x - (i / n) * w[n])
  const k = Math.floor(n * (0.06 + r() * 0.3))
  const amp = c.ath && !major ? Math.max(0, Math.log(c.ath) - base[k]) : 0
  const width = n * 0.035
  const logp = base.map((x, i) => x + amp * Math.exp(-(((i - k) / width) ** 2)))

  const out: Candle[] = []
  const vBase = (c.liquidity ?? c.price * c.supply) / (major ? 400 : 60)
  for (let i = 1; i <= n; i++) {
    const o = Math.exp(logp[i - 1])
    const cl = Math.exp(logp[i])
    const ret = Math.abs(logp[i] - logp[i - 1])
    out.push({
      t: start + i * STEP,
      o,
      c: cl,
      h: Math.max(o, cl) * (1 + Math.abs(gauss(r)) * vol * 0.4),
      l: Math.min(o, cl) * (1 - Math.abs(gauss(r)) * vol * 0.4),
      v: vBase * (0.25 + (ret / vol) * 0.6) * (0.4 + r()),
    })
  }
  cache.set(key, out)
  return out
}

export function aggregate(candles: Candle[], size: number): Candle[] {
  if (size <= 1) return candles
  const out: Candle[] = []
  for (let i = candles.length % size; i < candles.length; i += size) {
    const g = candles.slice(i, i + size)
    out.push({
      t: g[0].t,
      o: g[0].o,
      c: g[g.length - 1].c,
      h: Math.max(...g.map((x) => x.h)),
      l: Math.min(...g.map((x) => x.l)),
      v: g.reduce((s, x) => s + x.v, 0),
    })
  }
  return out
}

export const RANGES = {
  '1D': { size: 1, count: 96 },
  '1W': { size: 4, count: 168 },
  '1M': { size: 16, count: 180 },
  ALL: { size: 96, count: Infinity },
} as const
export type Range = keyof typeof RANGES

export function rangeCandles(c: Coin, range: Range) {
  const { size, count } = RANGES[range]
  const agg = aggregate(series(c), size)
  return count === Infinity ? agg : agg.slice(-count)
}

export function change(c: Coin, steps: number) {
  const s = series(c)
  if (s.length <= steps) return s.length ? (s[s.length - 1].c / s[0].o - 1) * 100 : 0
  return (s[s.length - 1].c / s[s.length - 1 - steps].c - 1) * 100
}

export const change24h = (c: Coin) => c.change24h ?? change(c, 96)

export function sparkline(c: Coin, points = 42) {
  const s = aggregate(series(c), 4).slice(-168)
  const step = Math.max(1, Math.floor(s.length / points))
  return s.filter((_, i) => i % step === 0).map((x) => x.c)
}

/** Buy/sell flow for the activity bars, derived from the last 24h of candles. */
export function flow(c: Coin, steps: number) {
  const r = rng(`${c.slug}-flow-${steps}`)
  const s = series(c).slice(-steps)
  let buyVol = 0
  let sellVol = 0
  for (const x of s) (x.c >= x.o ? (buyVol += x.v) : (sellVol += x.v))
  const trades = Math.round((buyVol + sellVol) / (c.kind === 'major' ? 900 : 60))
  const buys = Math.round(trades * (buyVol / (buyVol + sellVol || 1)) * (0.9 + r() * 0.2))
  return {
    buys,
    sells: Math.max(0, trades - buys),
    buyVol,
    sellVol,
    buyers: Math.round(buys * (0.25 + r() * 0.1)),
    sellers: Math.round((trades - buys) * (0.25 + r() * 0.1)),
    change: s.length ? (s[s.length - 1].c / s[0].o - 1) * 100 : 0,
  }
}

/* ---------- Holders, activity and theses (mock until indexed) ---------- */

const HANDLES = ['Ewan_btc', 'Mathis_btc', 'GainsuGoblino', 'cryp_theo', 'xrisborg', 'longterm.sol', 'treasuryhawk', 'futarchist', 'patientcapital', 'navhunter', 'slowmoney', 'onchainLP', 'buidlbacker', 'valuewallet']
const AVATARS = ['/ideas/builder-1.png', '/ideas/builder-2.png', '/ideas/builder-3.png', '/ideas/builder-4.png']
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const addr = (r: () => number) => Array.from({ length: 44 }, () => B58[Math.floor(r() * B58.length)]).join('')

export type Holder = { name: string; avatar?: string; address: string; tokens: number; avgEntry: number; heldDays: number; ico: boolean; thesis?: string; likes: number }

const MAJOR_THESES = [
  (t: string) => `DCA into $${t} every week, whatever the price. Core of the portfolio.`,
  (t: string) => `$${t} is the collateral everything else is priced against. Holding for years.`,
  (t: string) => `Adding ${t} under my average entry. Volatility is the price of admission.`,
]

const THESES = [
  (t: string) => `$${t} trades close to its treasury. Downside is capped, upside is the product shipping.`,
  (t: string) => `Builder ships weekly in public. Holding $${t} through the 3-month checkup.`,
  (t: string) => `Bought the ${t} ICO, adding under 2x treasury. Decision markets keep spending honest.`,
  (t: string) => `Fees already flow to the DAO. If volume holds, $${t} is cheap at this market cap.`,
  (t: string) => `Small ${t} position, long horizon. The founder only gets paid at 2x+, same as me.`,
]

export function holders(c: Coin): Holder[] {
  const r = rng(`${c.slug}-holders`)
  return Array.from({ length: 14 }, (_, i) => {
    const major = c.kind === 'major'
    const ico = !major && (i < 6 || r() > 0.6)
    const named = r() > 0.35
    const avgEntry = major ? c.price * (0.75 + r() * 0.55) : ico ? c.icoPrice : c.icoPrice * (1 + r() * (c.price / c.icoPrice))
    const base = major ? ((c.liquidity ?? 1e6) * 0.03) / c.price : c.supply * 0.06
    const tokens = (base / (i + 1.4) ** 1.15) * (0.7 + r() * 0.6)
    const pool = major ? MAJOR_THESES : THESES
    return {
      name: named ? HANDLES[(seedOf(c.slug) + i * 5) % HANDLES.length] : shortAddr(addr(r)),
      avatar: named ? AVATARS[i % AVATARS.length] : undefined,
      address: addr(r),
      tokens,
      avgEntry,
      heldDays: Math.max(1, Math.floor((Date.now() - Date.parse(c.launchedAt)) / 864e5 * (ico ? 1 : r()))),
      ico,
      thesis: r() > 0.55 ? pool[Math.floor(r() * pool.length)](c.ticker) : undefined,
      likes: Math.floor(r() * 400),
    }
  }).sort((x, y) => y.tokens - x.tokens)
}

export type Swap = { side: 'buy' | 'sell'; usd: number; tokens: number; price: number; who: string; ago: number }

export function swaps(c: Coin): Swap[] {
  const r = rng(`${c.slug}-swaps`)
  const s = series(c)
  return Array.from({ length: 18 }, (_, i) => {
    const candle = s[s.length - 1 - i * 2] ?? s[s.length - 1]
    const usd = 20 + r() ** 2 * 1800
    const side: Swap['side'] = r() > 0.47 ? 'buy' : 'sell'
    return { side, usd, tokens: usd / candle.c, price: candle.c, who: r() > 0.5 ? HANDLES[Math.floor(r() * HANDLES.length)] : shortAddr(addr(r)), ago: i * 7 + Math.floor(r() * 6) + 1 }
  })
}

export const ago = (minutes: number) => (minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`)

/** The viewer's demo positions. */
export const MY_POSITIONS = [
  { slug: 'btc', tokens: 0.0021, avgEntry: 71_200 },
  { slug: 'sol', tokens: 1.8, avgEntry: 92.4 },
  { slug: 'lfown', tokens: 65_900, avgEntry: 0.001 },
  { slug: 'accrue', tokens: 120_000, avgEntry: 0.001 },
  { slug: 'basket', tokens: 48_000, avgEntry: 0.0012 },
]
