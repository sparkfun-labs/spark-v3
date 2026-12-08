import type { Env, Item, Project } from './env'

export const now = () => new Date().toISOString()
export const day = (d = new Date()) => d.toISOString().slice(0, 10)
export const hour = (d = new Date()) => d.toISOString().slice(0, 13) + ':00:00.000Z'

/** ISO week key, e.g. 2026-W49 */
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const dayNum = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

/** Number parser that keeps "no data" as null instead of 0 */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

export const json = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback
  try {
    return JSON.parse(s) as T
  } catch {
    return fallback
  }
}

/**
 * Outbound requests are counted per invocation so a cron tick never exceeds
 * the Workers subrequest limit; tasks stop and resume from a cursor instead.
 */
export class Budget {
  used = 0
  constructor(public max: number) {}
  get left() {
    return this.max - this.used
  }
  take(n = 1) {
    if (this.used + n > this.max) throw new OutOfBudget()
    this.used += n
  }
}
export class OutOfBudget extends Error {
  constructor() {
    super('subrequest budget exhausted for this tick')
  }
}

export async function getJson<T = any>(budget: Budget, url: string, init?: RequestInit): Promise<T> {
  budget.take()
  const res = await fetch(url, init)
  const text = await res.text()
  if (!res.ok) throw new HttpError(res.status, `${new URL(url).host}${new URL(url).pathname} → ${res.status} ${text.slice(0, 200)}`)
  return JSON.parse(text) as T
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function projects(env: Env, where: 'all' | 'enabled' | 'catalog' = 'all'): Promise<Project[]> {
  const sql =
    where === 'enabled'
      ? 'SELECT * FROM projects WHERE enabled = 1 ORDER BY tier DESC, slug'
      : where === 'catalog'
        ? 'SELECT * FROM projects WHERE mint IS NOT NULL ORDER BY tier DESC, slug'
        : 'SELECT * FROM projects ORDER BY tier DESC, slug'
  // wound-down projects keep their history but are no longer collected
  const active = where === 'all' ? sql : sql.replace('WHERE', "WHERE status = 'active' AND")
  const { results } = await env.DB.prepare(active).all<Project>()
  return results
}

export async function setting(env: Env, key: string, fallback: number): Promise<number> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>()
  return num(row?.value) ?? fallback
}

export async function putCache(env: Env, key: string, value: unknown) {
  await env.DB.prepare('INSERT INTO cache (key, value, ts) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, ts = excluded.ts')
    .bind(key, JSON.stringify(value), now())
    .run()
}
export async function getCache<T = any>(env: Env, key: string): Promise<{ value: T; ts: string } | null> {
  const row = await env.DB.prepare('SELECT value, ts FROM cache WHERE key = ?').bind(key).first<{ value: string; ts: string }>()
  return row ? { value: JSON.parse(row.value) as T, ts: row.ts } : null
}

/** Normalised text fingerprint used for de-duplication */
export function fingerprint(text: string) {
  const t = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[@#$]\w+/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  let h = 2166136261
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36) + ':' + t.length
}

export async function insertItems(env: Env, items: Item[]) {
  if (!items.length) return 0
  const stmt = env.DB.prepare(
    `INSERT OR IGNORE INTO items (id, slug, source, kind, author, url, text, ts, meta, hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const created = now()
  const res = await env.DB.batch(
    items.map((i) =>
      stmt.bind(i.id, i.slug, i.source, i.kind, i.author, i.url, i.text, i.ts, JSON.stringify(i.meta ?? {}), i.text ? fingerprint(i.text) : null, created),
    ),
  )
  return res.reduce((n, r) => n + (r.meta.changes ?? 0), 0)
}

/** D1 caps bound parameters per statement; batch in chunks */
export async function batchChunks(env: Env, statements: D1PreparedStatement[], size = 80) {
  for (let i = 0; i < statements.length; i += size) await env.DB.batch(statements.slice(i, i + size))
}
