import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

/* ---------- Types (mirror the Worker API) ---------- */

export type Metrics = {
  ts: string
  price: number | null
  change24h: number | null
  change7d: number | null
  mcap: number | null
  nav: number | null
  navAs: number | null
  premium: number | null
  runwayMin: number | null
  runwayMax: number | null
  holders: number | null
  liquidity: number | null
}
export type ProjectRow = {
  slug: string
  name: string
  ticker: string | null
  mint: string | null
  image: string | null
  tagline: string | null
  description: string | null
  x: string | null
  team: string[]
  telegram: string | null
  links: Record<string, string>
  tier: 'v1' | 'later'
  enabled: boolean
  kind: 'ownership' | 'dao'
  status: 'active' | 'wound_down'
  icoPrice: number | null
  icoStartedAt: string | null
  metrics: Metrics | null
  conviction: { ltSupplyPct: number | null; quality: number | null; method: string; trend30d: number | null } | null
  latestNews: News | null
  liveVotes: number
}
/** A news card: theme, headline, 2-3 bullets, and the source it was written from */
export type News = { theme: string; title: string; bullets: string[]; sources: string[]; date: string | null; label: string }
export type Source =
  | { type: 'proposal'; title: string; status: string; outcome: string; traders: number | null; volume: number | null; createdAt: string | null; endsAt: string | null; venue: string; url: string }
  | { type: 'tweet'; name: string | null; handle: string | null; avatar: string | null; ts: string; text: string; likes: number; reposts: number; replies: number; url: string | null }
  | { type: 'telegram'; group: string | null; author: string | null; ts: string; text: string; url: string | null }
  | { type: 'note'; label: string; ts: string; text: string; url: string | null }
export type Fact = { id: string; kind: string; theme: string; text: string; url: string | null; source: string; ts: string | null; score: number; critical?: boolean }
export type Line = { text: string; sources: string[] }
export type Summary = {
  changed: Line
  debated: Line
  next: Line
  themes: { theme: Theme; points: Line[] }[]
  engine: string
  facts: Fact[]
  data: {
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
  upcoming: { slug: string; date: string | null; text: string; url: string | null; sourceId: string }[]
  createdAt?: string
}
export type Theme = 'governance' | 'treasury' | 'product' | 'team' | 'community' | 'risk'
export type Item = {
  id: string
  source: string
  kind: string
  author: string | null
  url: string | null
  text: string | null
  ts: string
  meta: Record<string, any>
  theme: Theme | null
  score: number | null
  critical: number
  noise: string | null
}
export type Alert = { id: string; slug: string; kind: string; severity: 'critical' | 'important'; title: string; body: string | null; url: string | null; ts: string }
export type Report = {
  id: number
  status: 'draft' | 'approved' | 'sent'
  engine: string
  createdAt: string
  week: string
  start: string
  end: string
  headline: { text: string; sources: string[]; slug: string } | null
  projects: Summary[]
  watch: { slug: string; date: string | null; text: string; url: string | null; sourceId: string; name: string }[]
}

/* ---------- Formatting: missing data is said, never shown as 0 ---------- */

export const NA = 'data not available'
export const fmtUsd = (v: number | null | undefined, digits = 1) => {
  if (v == null) return null
  const a = Math.abs(v)
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `$${(v / 1e6).toFixed(digits === 1 ? 2 : digits)}M`
  if (a >= 1e3) return `$${(v / 1e3).toFixed(digits)}K`
  return `$${v.toFixed(0)}`
}
export const fmtPrice = (v: number | null | undefined) => {
  if (v == null) return null
  if (v >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  if (v >= 1) return `$${v.toFixed(2)}`
  if (v >= 0.01) return `$${v.toFixed(4)}`
  return `$${v.toPrecision(3)}`
}
export const fmtPct = (v: number | null | undefined, digits = 1) => (v == null ? null : `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`)
export const fmtNum = (v: number | null | undefined) => (v == null ? null : v.toLocaleString('en-US'))
export const fmtDate = (s: string | null | undefined, withTime = false) =>
  s
    ? new Date(s).toLocaleString('en-US', withTime ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' })
    : null
export const ago = (s: string) => {
  const d = (Date.now() - Date.parse(s)) / 1000
  if (d < 60) return 'just now'
  if (d < 3600) return `${Math.floor(d / 60)} min ago`
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`
  if (d < 86400 * 30) return `${Math.floor(d / 86400)}d ago`
  return fmtDate(s)!
}
export const THEMES: Record<Theme, string> = { governance: 'Governance', treasury: 'Treasury', product: 'Product', team: 'Team', community: 'Community', risk: 'Risk' }
export const SOURCES: Record<string, string> = {
  x_project: 'X · project',
  x_team: 'X · team',
  x_search: 'X · discussions',
  telegram: 'Telegram',
  grok: 'Grok',
  resolved: '01Resolved',
}
export const label = (p: { ticker: string | null; name: string }) => (p.ticker ? `$${p.ticker}` : p.name)

/* ---------- Data fetching ---------- */

const cache = new Map<string, { at: number; data: unknown }>()

export async function api<T>(path: string, init?: RequestInit & { admin?: boolean }): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body) headers.set('content-type', 'application/json')
  const token = init?.admin ? adminToken() : null
  if (token) headers.set('authorization', `Bearer ${token}`)
  const res = await fetch(path, { ...init, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`)
  return data as T
}

export function useApi<T>(path: string | null, opts: { admin?: boolean; ttl?: number } = {}) {
  const key = path && `${opts.admin ? 'admin:' : ''}${path}`
  const hit = key ? cache.get(key) : undefined
  const [data, setData] = useState<T | undefined>(hit?.data as T | undefined)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!hit)
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!path || !key) return
    const n = ++seq.current
    setLoading(true)
    try {
      const d = await api<T>(path, { admin: opts.admin })
      cache.set(key, { at: Date.now(), data: d })
      if (n === seq.current) {
        setData(d)
        setError(null)
      }
    } catch (e) {
      if (n === seq.current) setError((e as Error).message)
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [path, key, opts.admin])

  useEffect(() => {
    const h = key ? cache.get(key) : undefined
    setData(h?.data as T | undefined)
    if (!h || Date.now() - h.at > (opts.ttl ?? 60_000)) void load()
    else setLoading(false)
  }, [key, load, opts.ttl])

  return { data, error, loading, reload: load }
}

/* ---------- The investor (anonymous id kept in this browser) ---------- */

/** An amount typed by hand for a coin picked from the list (coins found in a wallet use the wallet balance) */
export type Position = { amount: number | null; addedAt: string; /** found in a wallet when picked: gone from the wallets means sold */ fromWallet?: boolean }

/**
 * A followed coin the wallets no longer hold: it was found in a wallet when picked
 * (or, before wallets were saved, detected with a zero balance) and the latest sync no longer lists it.
 */
export const isSold = (p: Position | undefined, inWallets: boolean) => !inWallets && !!p && (p.fromWallet === true || p.amount === 0)
export type UserPrefs = {
  id: string
  follows: string[]
  /** first wallet, kept for older code paths */
  wallet: string | null
  wallets?: string[]
  email: string | null
  notifyWeekly: boolean
  notifyAlerts: boolean
  telegramLinked?: boolean
  positions?: Record<string, Position>
  demo?: boolean
}

const USER_KEY = 'spark-user'
const listeners = new Set<() => void>()
let user: UserPrefs = (() => {
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (raw) {
      const u = JSON.parse(raw) as UserPrefs
      // Before several wallets: a single address
      if (!u.wallets) u.wallets = u.wallet && !u.demo ? [u.wallet] : []
      return u
    }
  } catch {
    /* private mode */
  }
  return { id: crypto.randomUUID(), follows: [], wallet: null, wallets: [], email: null, notifyWeekly: true, notifyAlerts: true }
})()

let syncTimer: ReturnType<typeof setTimeout> | undefined
function persist(next: UserPrefs) {
  user = next
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l())
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    api<UserPrefs>('/api/users', { method: 'POST', body: JSON.stringify({ ...user, positions: undefined, demo: undefined, wallet: null, wallets: user.demo ? [] : (user.wallets ?? []) }) })
      .then((u) => {
        if (u.telegramLinked !== user.telegramLinked) persist({ ...user, telegramLinked: u.telegramLinked })
      })
      .catch(() => {})
  }, 400)
}

export function useUser() {
  const u = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => user,
  )
  return {
    user: u,
    update: (patch: Partial<UserPrefs>) => persist({ ...user, ...patch }),
    toggle: (slug: string) => persist({ ...user, follows: user.follows.includes(slug) ? user.follows.filter((s) => s !== slug) : [...user.follows, slug] }),
    refresh: () =>
      api<UserPrefs>(`/api/users/${user.id}`)
        .then((u) => persist({ ...user, telegramLinked: u.telegramLinked }))
        .catch(() => {}),
  }
}

/* ---------- Admin token (Mathis / Ewan) ---------- */

const ADMIN_KEY = 'spark-admin-token'
export const adminToken = () => {
  try {
    return localStorage.getItem(ADMIN_KEY)
  } catch {
    return null
  }
}
export const setAdminToken = (t: string | null) => {
  try {
    if (t) localStorage.setItem(ADMIN_KEY, t)
    else localStorage.removeItem(ADMIN_KEY)
  } catch {
    /* private mode */
  }
}

/* ---------- Tracker helpers ---------- */

export const shortDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null)
export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
export const utcStamp = (s: string | null | undefined) => (s ? `${new Date(s).toISOString().slice(0, 16).replace('T', ' ')} UTC` : null)

/* ---------- Wallet balances (read-only, resynced by the server) ---------- */

export type WalletSync = { wallet: string; syncedAt: string | null; coins: { slug: string; balance: number; value: number | null }[]; error?: string }

/** Balances of the investor's wallets: fetched on every visit, the server rereads a wallet when its copy is over an hour old */
export function useHoldings(wallets: string[]) {
  const key = wallets.length ? `/api/holdings?wallets=${wallets.join(',')}` : null
  const res = useApi<WalletSync[]>(key, { ttl: 0 })
  const bySlug: Record<string, { balance: number; value: number | null }> = {}
  for (const w of res.data ?? [])
    for (const c of w.coins) {
      const cur = bySlug[c.slug]
      bySlug[c.slug] = cur ? { balance: cur.balance + c.balance, value: cur.value != null || c.value != null ? (cur.value ?? 0) + (c.value ?? 0) : null } : { ...c }
    }
  return { ...res, bySlug }
}
