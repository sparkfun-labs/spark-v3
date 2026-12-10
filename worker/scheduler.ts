import type { Env, Project } from './env'
import { Budget, OutOfBudget, day, hour, isoWeek, now, projects } from './lib'
import { collectDaily, collectMetrics, collectProposals, snapshotHolders, syncCatalog, syncIcoWallets } from './sources/resolved'
import { collectAccounts, collectSearch } from './sources/x'
import { collectPublicChannel } from './sources/telegram'
import { collectPrices } from './sources/coingecko'
import { fillQueue, workQueue } from './sources/helius'
import { processItems } from './process/clean'
import { computeConviction } from './process/conviction'
import { checkAlerts } from './process/alerts'
import { notifyAlerts } from './notify'
import { assembleReport, periodFor, summarize } from './ai/report'

type Period = 'tick' | 'hour' | '3h' | 'day' | 'week'
type Task = {
  name: string
  period: Period
  /** earliest UTC hour for daily/weekly tasks (weekly tasks run on Mondays) */
  at?: number
  after?: string[]
  scope?: 'catalog' | 'enabled' | 'later'
  /** subrequests one project costs: a project is only started when the whole cost fits in the tick */
  cost?: number
  needs?: (env: Env) => boolean
  run: (env: Env, budget: Budget, p?: Project) => Promise<unknown>
}

/**
 * One cron (every 10 minutes) drives everything. Each tick works through the
 * tasks that are due, within a fixed subrequest budget, and resumes per-project
 * tasks from a cursor on the next tick.
 */
export const TASKS: Task[] = [
  { name: 'process', period: 'tick', run: (env) => processItems(env) },
  { name: 'catalog', period: 'day', at: 5, run: (env, b) => syncCatalog(env, b) },
  { name: 'metrics', period: 'hour', scope: 'enabled', cost: 3, run: (env, b, p) => collectMetrics(env, b, p!) },
  { name: 'proposals', period: 'hour', scope: 'catalog', cost: 1, run: (env, b, p) => collectProposals(env, b, p!) },
  { name: 'metrics_catalog', period: '3h', scope: 'later', cost: 3, run: (env, b, p) => collectMetrics(env, b, p!) },
  { name: 'x_accounts', period: 'hour', scope: 'enabled', cost: 3, needs: (e) => !!e.TWITTERAPI_KEY, run: (env, b, p) => collectAccounts(env, b, p!) },
  { name: 'telegram_public', period: 'hour', scope: 'enabled', run: (env, b, p) => collectPublicChannel(env, b, p!) },
  { name: 'x_search', period: '3h', scope: 'enabled', needs: (e) => !!e.TWITTERAPI_KEY, run: (env, b, p) => collectSearch(env, b, p!) },
  { name: 'holders', period: 'day', at: 6, scope: 'enabled', cost: 2, run: (env, b, p) => snapshotHolders(env, b, p!) },
  { name: 'ico_wallets', period: 'week', scope: 'enabled', run: (env, b, p) => syncIcoWallets(env, b, p!) },
  { name: 'daily_data', period: 'day', at: 6, scope: 'catalog', cost: 12, run: (env, b, p) => collectDaily(env, b, p!) },
  { name: 'conviction', period: 'day', at: 6, after: ['holders', 'ico_wallets', 'daily_data'], run: (env) => computeConviction(env) },
  { name: 'helius_fill', period: 'day', at: 7, after: ['holders'], needs: (e) => !!e.HELIUS_API_KEY, run: (env) => fillQueue(env) },
  { name: 'helius_work', period: 'tick', needs: (e) => !!e.HELIUS_API_KEY, run: (env, b) => workQueue(env, b) },
  {
    name: 'summaries',
    period: 'week',
    at: 7,
    scope: 'enabled',
    after: ['conviction'],
    run: (env, _b, p) => {
      const { start, end } = periodFor()
      return summarize(env, p!, start, end)
    },
  },
  {
    name: 'report',
    period: 'week',
    at: 7,
    after: ['summaries'],
    run: (env) => {
      const { start, end, week } = periodFor()
      return assembleReport(env, start, end, week)
    },
  },
  { name: 'process_late', period: 'tick', run: (env) => processItems(env) },
  { name: 'alerts', period: 'tick', run: (env) => checkAlerts(env) },
  { name: 'notify', period: 'tick', run: (env, b) => notifyAlerts(env, b) },
  // Last: a pause here (CoinGecko's 25 calls a minute, or the tick's budget) ends the tick, so it must not hold back the tasks above
  { name: 'prices', period: '3h', scope: 'catalog', cost: 3, needs: (e) => !!e.COINGECKO_API_KEY, run: (env, b, p) => collectPrices(env, b, p!) },
]

function periodKey(period: Period, d = new Date()) {
  switch (period) {
    case 'tick':
      return d.toISOString().slice(0, 16)
    case 'hour':
      return hour(d)
    case '3h':
      return `${day(d)}T${Math.floor(d.getUTCHours() / 3)}`
    case 'day':
      return day(d)
    case 'week':
      return isoWeek(d)
  }
}

type State = { name: string; period_key: string | null; cursor: number; last_error: string | null }

async function state(env: Env, name: string): Promise<State> {
  return (await env.DB.prepare('SELECT name, period_key, cursor, last_error FROM tasks WHERE name = ?').bind(name).first<State>()) ?? { name, period_key: null, cursor: 0, last_error: null }
}
async function save(env: Env, name: string, patch: { period_key?: string | null; cursor?: number; ok?: boolean; error?: string | null }) {
  await env.DB.prepare(
    `INSERT INTO tasks (name, period_key, cursor, last_run, last_ok, last_error, runs) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)
     ON CONFLICT(name) DO UPDATE SET
       period_key = COALESCE(?2, period_key), cursor = COALESCE(?3, cursor), last_run = ?4,
       last_ok = COALESCE(?5, last_ok), last_error = ?6, runs = runs + 1`,
  )
    .bind(name, patch.period_key ?? null, patch.cursor ?? null, now(), patch.ok ? now() : null, patch.error ?? null)
    .run()
}

function isDue(t: Task, s: State, d: Date) {
  const key = periodKey(t.period, d)
  if (s.period_key === key) return false
  if (t.period === 'tick') return true
  if (s.period_key == null) return true // never ran: bootstrap right away
  // A new ISO week starts on Monday, so weekly tasks run on Monday from `at`, or catch up later in the week
  if (t.at != null && d.getUTCHours() < t.at) return false
  return true
}

export async function tick(env: Env, opts: { budget?: number; only?: string[] } = {}) {
  const budget = new Budget(opts.budget ?? 45)
  const d = new Date()
  const log: string[] = []
  for (const t of TASKS) {
    if (opts.only && !opts.only.includes(t.name)) continue
    if (t.needs && !t.needs(env)) continue
    const s = await state(env, t.name)
    if (!opts.only && !isDue(t, s, d)) continue
    if (t.after) {
      let blocked = false
      for (const dep of t.after) {
        const depTask = TASKS.find((x) => x.name === dep)!
        if (depTask.needs && !depTask.needs(env)) continue
        const ds = await state(env, dep)
        if (ds.period_key !== periodKey(depTask.period, d) || ds.cursor !== 0) blocked = true
      }
      if (blocked && !opts.only) continue
    }

    const key = periodKey(t.period, d)
    if (!t.scope) {
      try {
        const res = await t.run(env, budget)
        // A task can report { done: false } to be resumed on the next tick
        const finished = !(res && typeof res === 'object' && (res as { done?: boolean }).done === false)
        await save(env, t.name, { period_key: finished ? key : null, cursor: 0, ok: true, error: null })
        log.push(`${t.name}: ok ${res !== undefined ? JSON.stringify(res).slice(0, 120) : ''}`)
      } catch (e) {
        if (e instanceof OutOfBudget) {
          log.push(`${t.name}: paused (budget)`)
          break
        }
        // Persistent errors are recorded and retried next period, not on every tick
        await save(env, t.name, { period_key: t.period === 'tick' ? null : key, cursor: 0, error: String(e).slice(0, 500) })
        log.push(`${t.name}: error ${String(e).slice(0, 160)}`)
      }
      continue
    }

    const list = t.scope === 'later' ? (await projects(env, 'catalog')).filter((p) => !p.enabled) : await projects(env, t.scope)
    let i = s.period_key === key ? 0 : s.cursor
    const errors: string[] = []
    let paused = false
    for (; i < list.length; i++) {
      if (t.cost && budget.left < t.cost) {
        paused = true
        break
      }
      try {
        await t.run(env, budget, list[i])
      } catch (e) {
        if (e instanceof OutOfBudget) {
          paused = true
          break
        }
        errors.push(`${list[i].slug}: ${String(e).slice(0, 160)}`)
      }
    }
    if (paused) {
      await save(env, t.name, { cursor: i, error: errors.join(' | ') || null })
      log.push(`${t.name}: paused at ${i}/${list.length}`)
      break
    }
    await save(env, t.name, { period_key: key, cursor: 0, ok: errors.length === 0, error: errors.join(' | ') || null })
    log.push(`${t.name}: ${list.length - errors.length}/${list.length} ok${errors.length ? ' — ' + errors.join(' | ') : ''}`)
  }
  log.push(`subrequests: ${budget.used}/${budget.max}`)
  return log
}
