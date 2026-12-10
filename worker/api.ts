import type { Env, Project } from './env'
import { Budget, getCache, json, now } from './lib'
import { crossHoldings } from './sources/helius'
import { ingest, type IngestMessage } from './sources/telegram'
import { walletHoldings } from './sources/resolved'
import { personalise, type ReportContent } from './ai/report'
import { sendReport, telegramWebhook } from './notify'
import { TASKS, tick } from './scheduler'

const ok = (data: unknown, status = 200, cache = 0) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache ? `public, max-age=${cache}` : 'no-store' },
  })
const err = (message: string, status = 400) => ok({ error: message }, status)

/** Constant-time comparison for bearer tokens */
function sameToken(a: string | null, b: string | undefined) {
  if (!a || !b || a.length !== b.length) return false
  let x = 0
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return x === 0
}
const bearer = (req: Request) => req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null

function publicProject(p: Project) {
  return {
    slug: p.slug,
    name: p.name,
    ticker: p.ticker,
    mint: p.mint,
    image: p.image,
    tagline: p.tagline,
    description: p.description,
    x: p.x_handle,
    team: json<string[]>(p.team_x, []),
    telegram: p.telegram,
    links: json<Record<string, string>>(p.links, {}),
    tier: p.tier,
    enabled: !!p.enabled,
    icoPrice: p.ico_price,
    icoStartedAt: p.ico_started_at,
    kind: p.kind,
    status: p.status,
  }
}

/* ---------- News cards (what the wallet and token pages show) ---------- */

type Card = { theme: string; title: string; bullets: string[]; sources: string[]; date: string | null; label: string }
const proposalStatus = (x: any) => (x.status === 'live' ? 'live' : x.result === 'approved' ? 'passed' : x.result === 'rejected' ? 'failed' : x.status)
const usd = (v: number | null) => (v == null ? 'volume not available' : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(0)}`)

/**
 * One row per proposal title. A proposal relaunched with the same title (often after a first
 * attempt that never traded) is a new pubkey: keep the attempt that went furthest, then the newest.
 * Expects rows newest first; keeps that order.
 */
const STAGE: Record<string, number> = { resolved: 3, live: 2 }
function uniqueProposals<T extends { title?: string | null; status?: string | null; slug?: string }>(rows: T[]): T[] {
  const best = new Map<string, T>()
  const key = (x: T) => `${x.slug ?? ''}|${(x.title ?? '').trim().toLowerCase()}`
  for (const x of rows) {
    const k = key(x)
    const cur = best.get(k)
    if (!cur || (STAGE[x.status ?? ''] ?? 1) > (STAGE[cur.status ?? ''] ?? 1)) best.set(k, x)
  }
  return rows.filter((x) => best.get(key(x)) === x)
}

/** Governance card built from a proposal: used for coins without an AI summary */
function proposalCard(x: any): Card {
  const st = proposalStatus(x)
  return {
    theme: 'governance',
    title: `${x.status === 'live' ? 'Vote open' : `Proposal ${st}`}: ${x.title}`,
    bullets: [
      x.status === 'live' ? `Decision market closes ${x.ends_at ? new Date(x.ends_at).toUTCString().slice(5, 22) + ' UTC' : '(date not available)'}` : `Outcome: ${st}`,
      `${x.traders ?? 'Unknown number of'} traders, ${usd(x.volume)} volume`,
    ],
    sources: [`p.${x.pubkey.slice(0, 8)}`],
    date: x.status === 'live' ? x.created_at : (x.ends_at ?? x.created_at),
    label: 'Governance · MetaDAO futarchy',
  }
}

/** Cards from a stored summary, newest first, each with the label of its main source */
function summaryCards(content: any): Card[] {
  const facts = new Map<string, any>((content?.facts ?? []).map((f: any) => [f.id, f]))
  return ((content?.news ?? []) as Omit<Card, 'label'>[])
    .map((c) => ({ ...c, label: facts.get(c.sources[0])?.source ?? 'Spark' }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
}

const isWallet = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
const isId = (s: string) => /^[a-zA-Z0-9-]{16,64}$/.test(s)

export async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '')
  const m = (re: RegExp) => path.match(re)
  const method = req.method

  /* ---------- Public read API ---------- */

  if (path === '/api/projects' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT p.*, m.price, m.change24h, m.change7d, m.mcap, m.nav, m.nav_as, m.premium_pct, m.runway_min, m.runway_max, m.holders, m.liquidity, m.ts AS metrics_ts,
              c.lt_supply_pct, c.quality_holders, c.method AS conviction_method, c.detail AS conviction_detail
       FROM projects p
       LEFT JOIN metrics m ON m.slug = p.slug AND m.ts = (SELECT MAX(ts) FROM metrics WHERE slug = p.slug)
       LEFT JOIN conviction c ON c.slug = p.slug AND c.day = (SELECT MAX(day) FROM conviction WHERE slug = p.slug)
       WHERE p.mint IS NOT NULL
       ORDER BY p.tier DESC, m.mcap DESC`,
    ).all<any>()
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
    const [summ, live, props] = await Promise.all([
      env.DB.prepare('SELECT s.slug, s.content FROM summaries s WHERE s.created_at = (SELECT MAX(created_at) FROM summaries WHERE slug = s.slug)').all<any>(),
      env.DB.prepare(`SELECT slug, COUNT(*) AS n FROM proposals WHERE status = 'live' GROUP BY slug`).all<any>(),
      env.DB.prepare('SELECT * FROM proposals WHERE COALESCE(ends_at, created_at) > ? ORDER BY COALESCE(ends_at, created_at) DESC').bind(since30).all<any>(),
    ])
    const latest = new Map<string, Card>()
    for (const r of summ.results) {
      const c = summaryCards(json(r.content, {}))[0]
      if (c) latest.set(r.slug, c)
    }
    for (const x of uniqueProposals(props.results)) if (!latest.has(x.slug)) latest.set(x.slug, proposalCard(x))
    const votes = new Map(live.results.map((r: any) => [r.slug, r.n as number]))
    return ok(
      results.map((r) => ({
        latestNews: latest.get(r.slug) ?? null,
        liveVotes: votes.get(r.slug) ?? 0,
        ...publicProject(r),
        metrics: r.metrics_ts
          ? { ts: r.metrics_ts, price: r.price, change24h: r.change24h, change7d: r.change7d, mcap: r.mcap, nav: r.nav, navAs: r.nav_as, premium: r.premium_pct, runwayMin: r.runway_min, runwayMax: r.runway_max, holders: r.holders, liquidity: r.liquidity }
          : null,
        conviction: r.lt_supply_pct != null ? { ltSupplyPct: r.lt_supply_pct, quality: r.quality_holders, method: r.conviction_method, trend30d: json<any>(r.conviction_detail, {}).trend30d ?? null } : null,
      })),
      200,
      60,
    )
  }

  let hit = m(/^\/api\/projects\/([\w.-]+)$/)
  if (hit && method === 'GET') {
    const p = await env.DB.prepare('SELECT * FROM projects WHERE slug = ?').bind(hit[1]).first<Project>()
    if (!p) return err('unknown project', 404)
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
    const [metrics, history, proposals, conviction, summary, alerts, chart, tranches, pkg, treasury, revenues, expenses, growth, distribution, cross, counts] = await Promise.all([
      env.DB.prepare('SELECT * FROM metrics WHERE slug = ? ORDER BY ts DESC LIMIT 1').bind(p.slug).first(),
      env.DB.prepare('SELECT ts, price, nav, nav_as, premium_pct, holders FROM metrics WHERE slug = ? AND ts > ? ORDER BY ts').bind(p.slug, since30).all(),
      env.DB.prepare('SELECT * FROM proposals WHERE slug = ? ORDER BY created_at DESC LIMIT 12').bind(p.slug).all(),
      env.DB.prepare('SELECT * FROM conviction WHERE slug = ? ORDER BY day DESC LIMIT 60').bind(p.slug).all(),
      env.DB.prepare('SELECT content, created_at FROM summaries WHERE slug = ? ORDER BY created_at DESC LIMIT 1').bind(p.slug).first<{ content: string; created_at: string }>(),
      env.DB.prepare('SELECT * FROM alerts WHERE slug = ? ORDER BY ts DESC LIMIT 10').bind(p.slug).all(),
      getCache(env, `chart:${p.slug}`),
      getCache(env, `tranches:${p.slug}`),
      getCache(env, `package:${p.slug}`),
      getCache(env, `treasury:${p.slug}`),
      getCache(env, `revenues:${p.slug}`),
      getCache(env, `expenses:${p.slug}`),
      getCache(env, `growth:${p.slug}`),
      getCache(env, `distribution:${p.slug}`),
      crossHoldings(env, p.slug),
      env.DB.prepare(`SELECT source, COUNT(*) AS n, SUM(CASE WHEN noise IS NULL THEN 1 ELSE 0 END) AS kept FROM items WHERE slug = ? AND ts > ? GROUP BY source`).bind(p.slug, new Date(Date.now() - 7 * 86400000).toISOString()).all(),
    ])
    const tr = treasury?.value
    const firstSnapshot = await env.DB.prepare('SELECT MIN(day) AS day FROM holder_snapshots WHERE slug = ?').bind(p.slug).first<{ day: string | null }>()
    const latestM = metrics as any
    const weekAgo = latestM ? [...(history.results as any[])].reverse().find((h) => Date.parse(h.ts) <= Date.parse(latestM.ts) - 7 * 86400000) : null
    const content = summary ? json<any>(summary.content, {}) : null
    const uniqueProps = uniqueProposals(proposals.results as any[])
    const recentProposals = uniqueProps.filter((x) => (x.ends_at ?? x.created_at) > since30 || x.status === 'live')
    let news = summaryCards(content)
    if (!news.length) news = recentProposals.slice(0, 4).map(proposalCard)
    return ok(
      {
        project: publicProject(p),
        news,
        facts: content?.facts ?? [],
        holders7d: latestM?.holders != null && weekAgo?.holders != null ? latestM.holders - weekAgo.holders : null,
        firstSnapshot: firstSnapshot?.day ?? null,
        liveVotes: (proposals.results as any[]).filter((x) => x.status === 'live').length,
        metrics,
        history: history.results,
        chart: chart?.value ?? null,
        proposals: uniqueProps,
        conviction: conviction.results.map((c: any) => ({ ...c, detail: json(c.detail, {}) })),
        summary: summary ? { ...json<any>(summary.content, {}), createdAt: summary.created_at } : null,
        alerts: alerts.results,
        tranches: tranches?.value ?? null,
        performancePackage: pkg?.value ?? null,
        treasury: tr
          ? {
              total: tr.totalAssetsValue ?? null,
              assets: (tr.groupedAssets ?? []).map((a: any) => ({
                symbol: a.token?.symbol ?? null,
                mint: a.tokenAddress,
                amount: a.token?.decimals != null ? Number(a.amount) / 10 ** a.token.decimals : null,
                value: a.token?.decimals != null && a.token?.usdPrice != null ? (Number(a.amount) / 10 ** a.token.decimals) * Number(a.token.usdPrice) : null,
                image: a.token?.url ?? null,
              }))
                .sort((x: any, y: any) => (y.value ?? 0) - (x.value ?? 0))
                .slice(0, 10),
            }
          : null,
        revenues: revenues?.value ?? null,
        expenses: expenses?.value ?? null,
        growth: growth?.value ?? null,
        distribution: distribution?.value ?? null,
        cross,
        sources7d: counts.results,
      },
      200,
      60,
    )
  }

  // The original behind a news card: a post, a group message or a decision market
  hit = m(/^\/api\/projects\/([\w.-]+)\/source$/)
  if (hit && method === 'GET') {
    const id = url.searchParams.get('id') ?? ''
    const slug = hit[1]
    const proposal = async (prefix: string) => {
      const x = await env.DB.prepare('SELECT * FROM proposals WHERE slug = ? AND pubkey LIKE ? LIMIT 1').bind(slug, `${prefix}%`).first<any>()
      if (!x) return null
      return {
        type: 'proposal',
        title: x.title,
        status: x.status,
        outcome: proposalStatus(x),
        traders: x.traders,
        volume: x.volume,
        createdAt: x.created_at,
        endsAt: x.ends_at,
        venue: 'MetaDAO futarchy',
        url: `https://solscan.io/account/${x.pubkey}`,
      }
    }
    if (id.startsWith('p.')) {
      const r = await proposal(id.slice(2))
      return r ? ok(r, 200, 300) : err('unknown source', 404)
    }
    if (id.startsWith('i.')) {
      const i = await env.DB.prepare('SELECT * FROM items WHERE slug = ? AND id = ?').bind(slug, id.slice(2)).first<any>()
      if (!i) return err('unknown source', 404)
      const meta = json<any>(i.meta, {})
      if (i.source === 'resolved' && /^resolved:(proposal|result):/.test(i.id)) {
        const r = await proposal(i.id.split(':')[2])
        if (r) return ok(r, 200, 300)
      }
      if (i.source.startsWith('x_'))
        return ok(
          { type: 'tweet', name: meta.name ?? null, handle: i.author, avatar: meta.avatar ?? null, ts: i.ts, text: i.text, likes: meta.likes ?? 0, reposts: meta.retweets ?? 0, replies: meta.replies ?? 0, url: i.url },
          200,
          300,
        )
      if (i.source === 'telegram') return ok({ type: 'telegram', group: meta.chat ?? i.author ?? null, author: meta.from ?? null, ts: i.ts, text: i.text, url: i.url }, 200, 300)
      return ok({ type: 'note', label: i.source === 'grok' ? 'Grok summary of X' : i.source, ts: i.ts, text: i.text, url: i.url }, 200, 300)
    }
    return err('unknown source', 404)
  }

  hit = m(/^\/api\/projects\/([\w.-]+)\/items$/)
  if (hit && method === 'GET') {
    const source = url.searchParams.get('source')
    const theme = url.searchParams.get('theme')
    const noise = url.searchParams.get('noise') === '1'
    const before = url.searchParams.get('before') ?? '9999'
    const where = ['slug = ?', 'processed = 1', 'ts < ?', noise ? 'noise IS NOT NULL' : 'noise IS NULL']
    const args: unknown[] = [hit[1], before]
    if (source) {
      where.push('source = ?')
      args.push(source)
    }
    if (theme) {
      where.push('theme = ?')
      args.push(theme)
    }
    const { results } = await env.DB.prepare(`SELECT id, source, kind, author, url, text, ts, meta, theme, score, critical, noise FROM items WHERE ${where.join(' AND ')} ORDER BY ts DESC LIMIT 40`)
      .bind(...args)
      .all<any>()
    return ok(results.map((r) => ({ ...r, meta: json(r.meta, {}) })))
  }

  if (path === '/api/report' && method === 'GET') {
    const id = url.searchParams.get('id')
    const follows = url.searchParams.get('follows')
    const includeDraft = sameToken(bearer(req), env.ADMIN_TOKEN)
    const row = id
      ? await env.DB.prepare('SELECT * FROM reports WHERE id = ?').bind(Number(id)).first<any>()
      : await env.DB.prepare(`SELECT * FROM reports ${includeDraft ? '' : "WHERE status != 'draft'"} ORDER BY created_at DESC LIMIT 1`).first<any>()
    if (!row || (row.status === 'draft' && !includeDraft)) return ok({ report: null, pendingReview: !!(await env.DB.prepare(`SELECT 1 FROM reports WHERE status = 'draft'`).first()) })
    const view = personalise(json<ReportContent>(row.content, null as any), follows ? follows.split(',').filter(Boolean) : null)
    return ok({ report: { id: row.id, status: row.status, engine: row.engine, createdAt: row.created_at, approvedAt: row.approved_at, ...view } })
  }

  // "My week": the latest summary of each followed project, assembled like a report (available before any report is approved)
  if (path === '/api/week' && method === 'GET') {
    const follows = (url.searchParams.get('follows') ?? '').split(',').filter(Boolean).slice(0, 50)
    if (!follows.length) return ok({ week: null })
    const blocks: Record<string, any> = {}
    let start = '9999'
    let end = ''
    let generatedAt = ''
    for (const slug of follows) {
      const row = await env.DB.prepare('SELECT content, period_start, period_end, created_at FROM summaries WHERE slug = ? ORDER BY created_at DESC LIMIT 1').bind(slug).first<any>()
      if (!row) continue
      blocks[slug] = json(row.content, {})
      if (row.period_start < start) start = row.period_start
      if (row.period_end > end) end = row.period_end
      if (row.created_at > generatedAt) generatedAt = row.created_at
    }
    if (!Object.keys(blocks).length) return ok({ week: null })
    return ok({ week: personalise({ week: '', start, end, generatedAt, projects: blocks }, follows) }, 200, 60)
  }

  if (path === '/api/reports' && method === 'GET') {
    const includeDraft = sameToken(bearer(req), env.ADMIN_TOKEN)
    const { results } = await env.DB.prepare(`SELECT id, week, status, engine, created_at, approved_at, sent_at FROM reports ${includeDraft ? '' : "WHERE status != 'draft'"} ORDER BY created_at DESC LIMIT 30`).all()
    return ok(results)
  }

  if (path === '/api/alerts' && method === 'GET') {
    const slugs = url.searchParams.get('slugs')?.split(',').filter(Boolean)
    const q = slugs?.length
      ? env.DB.prepare(`SELECT * FROM alerts WHERE slug IN (${slugs.map(() => '?').join(',')}) ORDER BY ts DESC LIMIT 50`).bind(...slugs)
      : env.DB.prepare('SELECT * FROM alerts ORDER BY ts DESC LIMIT 50')
    return ok((await q.all()).results)
  }

  // One wallet, read fresh from 01Resolved (adding a wallet or the Refresh button)
  hit = m(/^\/api\/wallet\/([1-9A-HJ-NP-Za-km-z]{32,44})$/)
  if (hit && method === 'GET') return ok(await syncWallet(env, hit[1]))

  // The investor's wallets: stored balances, resynced when older than an hour
  if (path === '/api/holdings' && method === 'GET') {
    const wallets = [...new Set((url.searchParams.get('wallets') ?? '').split(',').filter(isWallet))].slice(0, MAX_WALLETS)
    return ok(await Promise.all(wallets.map((w) => storedWallet(env, w))))
  }

  /* ---------- Users (anonymous id kept in the browser) ---------- */

  if (path === '/api/users' && method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as any
    const id = typeof body.id === 'string' && isId(body.id) ? body.id : crypto.randomUUID()
    const follows = Array.isArray(body.follows) ? body.follows.filter((s: unknown) => typeof s === 'string').slice(0, 50) : []
    const wallets = Array.isArray(body.wallets) ? [...new Set(body.wallets.filter((w: unknown) => typeof w === 'string' && isWallet(w)))].slice(0, MAX_WALLETS) : []
    const wallet = (wallets[0] as string | undefined) ?? (typeof body.wallet === 'string' && isWallet(body.wallet) ? body.wallet : null)
    const email = typeof body.email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email) ? body.email.slice(0, 200) : null
    await env.DB.prepare(
      `INSERT INTO users (id, wallet, wallets, email, follows, notify_weekly, notify_alerts, created_at, updated_at) VALUES (?1, ?2, ?8, ?3, ?4, ?5, ?6, ?7, ?7)
       ON CONFLICT(id) DO UPDATE SET wallet = ?2, wallets = ?8, email = ?3, follows = ?4, notify_weekly = ?5, notify_alerts = ?6, updated_at = ?7`,
    )
      .bind(id, wallet, email, JSON.stringify(follows), body.notifyWeekly === false ? 0 : 1, body.notifyAlerts === false ? 0 : 1, now(), JSON.stringify(wallets))
      .run()
    return ok(await getUser(env, id))
  }
  hit = m(/^\/api\/users\/([a-zA-Z0-9-]{16,64})$/)
  if (hit && method === 'GET') {
    const u = await getUser(env, hit[1])
    return u ? ok(u) : err('unknown user', 404)
  }

  if (path === '/api/config' && method === 'GET') {
    return ok({
      telegramBot: env.TELEGRAM_BOT_USERNAME ?? null,
      email: !!(env.RESEND_API_KEY && env.EMAIL_FROM),
      sources: {
        resolved: !!env.RESOLVED_API_KEY,
        x: !!env.TWITTERAPI_KEY,
        helius: !!env.HELIUS_API_KEY,
        claude: !!env.ANTHROPIC_API_KEY,
        telegramBot: !!env.TELEGRAM_BOT_TOKEN,
      },
    })
  }

  /* ---------- Integrations ---------- */

  if (path === '/api/telegram/webhook' && method === 'POST') {
    if (!env.TELEGRAM_WEBHOOK_SECRET || !sameToken(req.headers.get('x-telegram-bot-api-secret-token'), env.TELEGRAM_WEBHOOK_SECRET)) return err('forbidden', 403)
    await telegramWebhook(env, await req.json())
    return ok({ ok: true })
  }

  if (path === '/api/ingest/telegram' && method === 'POST') {
    if (!sameToken(bearer(req), env.INGEST_TOKEN)) return err('forbidden', 403)
    const body = (await req.json().catch(() => null)) as { messages?: IngestMessage[] } | null
    if (!Array.isArray(body?.messages)) return err('expected { messages: [] }')
    return ok(await ingest(env, body.messages.slice(0, 500)))
  }

  /* ---------- Admin (Mathis / Ewan) ---------- */

  if (path.startsWith('/api/admin/')) {
    if (!sameToken(bearer(req), env.ADMIN_TOKEN)) return err('forbidden', 403)

    if (path === '/api/admin/status' && method === 'GET') {
      const [tasks, counts, settings, watched, projects, noise] = await Promise.all([
        env.DB.prepare('SELECT * FROM tasks ORDER BY name').all(),
        env.DB.prepare(
          `SELECT (SELECT COUNT(*) FROM items) AS items, (SELECT COUNT(*) FROM items WHERE noise IS NOT NULL) AS noise, (SELECT COUNT(*) FROM metrics) AS metrics,
                  (SELECT COUNT(*) FROM holder_snapshots) AS holder_rows, (SELECT COUNT(*) FROM alerts) AS alerts, (SELECT COUNT(*) FROM users) AS users,
                  (SELECT COUNT(*) FROM helius_queue WHERE done = 0) AS helius_pending, (SELECT COUNT(*) FROM wallet_tokens) AS wallet_tokens`,
        ).first(),
        env.DB.prepare('SELECT * FROM settings ORDER BY key').all(),
        env.DB.prepare('SELECT * FROM watched_tokens ORDER BY category, symbol').all(),
        env.DB.prepare('SELECT * FROM projects ORDER BY tier DESC, enabled DESC, name').all<Project>(),
        env.DB.prepare('SELECT noise, COUNT(*) AS n FROM items WHERE noise IS NOT NULL GROUP BY noise ORDER BY n DESC').all(),
      ])
      return ok({
        tasks: tasks.results,
        taskNames: TASKS.map((t) => t.name),
        counts,
        settings: settings.results,
        watched: watched.results,
        projects: projects.results.map((p) => ({ ...publicProject(p), telegramPublic: p.telegram_public, telegramChatId: p.telegram_chat_id, searchTerms: json(p.search_terms, []) })),
        noise: noise.results,
      })
    }

    if (path === '/api/admin/run' && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { tasks?: string[] }
      const only = body.tasks?.filter((t) => TASKS.some((x) => x.name === t))
      if (only?.length) await env.DB.prepare(`UPDATE tasks SET period_key = NULL WHERE name IN (${only.map(() => '?').join(',')})`).bind(...only).run()
      return ok({ log: await tick(env, { only: only?.length ? only : undefined }) })
    }

    hit = m(/^\/api\/admin\/projects\/([\w.-]+)$/)
    if (hit && method === 'PUT') {
      const b = (await req.json().catch(() => ({}))) as any
      const list = (v: unknown) => (Array.isArray(v) ? JSON.stringify(v.map(String).map((s) => s.trim().replace(/^@/, '')).filter(Boolean)) : null)
      await env.DB.prepare(
        `UPDATE projects SET x_handle = COALESCE(?, x_handle), team_x = COALESCE(?, team_x), telegram = COALESCE(?, telegram),
           telegram_public = COALESCE(?, telegram_public), telegram_chat_id = COALESCE(?, telegram_chat_id), search_terms = COALESCE(?, search_terms),
           enabled = COALESCE(?, enabled), tier = COALESCE(?, tier), updated_at = ? WHERE slug = ?`,
      )
        .bind(
          typeof b.x === 'string' ? b.x.replace(/^@/, '') : null,
          list(b.team),
          typeof b.telegram === 'string' ? b.telegram : null,
          typeof b.telegramPublic === 'string' ? b.telegramPublic : null,
          typeof b.telegramChatId === 'string' ? b.telegramChatId : null,
          Array.isArray(b.searchTerms) ? JSON.stringify(b.searchTerms.map(String)) : null,
          typeof b.enabled === 'boolean' ? (b.enabled ? 1 : 0) : null,
          b.tier === 'v1' || b.tier === 'later' ? b.tier : null,
          now(),
          hit[1],
        )
        .run()
      return ok({ ok: true })
    }

    if (path === '/api/admin/settings' && method === 'PUT') {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
      const stmts = Object.entries(b)
        .filter(([, v]) => v !== null && v !== '' && Number.isFinite(Number(v)))
        .map(([k, v]) => env.DB.prepare('UPDATE settings SET value = ? WHERE key = ?').bind(String(v), k))
      if (stmts.length) await env.DB.batch(stmts)
      return ok({ ok: true })
    }

    if (path === '/api/admin/watched' && method === 'PUT') {
      const b = (await req.json().catch(() => ({}))) as any
      if (!b.symbol) return err('symbol required')
      if (b.remove) await env.DB.prepare('DELETE FROM watched_tokens WHERE symbol = ?').bind(String(b.symbol).toUpperCase()).run()
      else
        await env.DB.prepare('INSERT OR REPLACE INTO watched_tokens (symbol, mint, name, category, note) VALUES (?, ?, ?, ?, ?)')
          .bind(String(b.symbol).toUpperCase(), b.mint || null, b.name || null, b.category || null, b.note || null)
          .run()
      return ok({ ok: true })
    }

    hit = m(/^\/api\/admin\/reports\/(\d+)\/(approve|send)$/)
    if (hit && method === 'POST') {
      const id = Number(hit[1])
      if (hit[2] === 'approve') {
        await env.DB.prepare(`UPDATE reports SET status = 'approved', approved_at = ? WHERE id = ? AND status = 'draft'`).bind(now(), id).run()
        return ok({ ok: true })
      }
      return ok({ sent: await sendReport(env, new Budget(45), id) })
    }
  }

  return err('not found', 404)
}

async function getUser(env: Env, id: string) {
  const u = await env.DB.prepare('SELECT id, wallet, wallets, email, telegram_chat_id, follows, notify_weekly, notify_alerts FROM users WHERE id = ?').bind(id).first<any>()
  if (!u) return null
  return { id: u.id, wallet: u.wallet, wallets: json<string[]>(u.wallets, []), email: u.email, telegramLinked: !!u.telegram_chat_id, follows: json<string[]>(u.follows, []), notifyWeekly: !!u.notify_weekly, notifyAlerts: !!u.notify_alerts }
}

/* ---------- Wallet balances (read-only, kept per wallet on the server) ---------- */

const MAX_WALLETS = 10
const WALLET_TTL = 3600000

async function syncWallet(env: Env, wallet: string) {
  const coins = await walletHoldings(env, wallet)
  const syncedAt = now()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM wallet_holdings WHERE wallet = ?').bind(wallet),
    ...coins.map((c) => env.DB.prepare('INSERT INTO wallet_holdings (wallet, slug, balance, value) VALUES (?, ?, ?, ?)').bind(wallet, c.slug, c.balance, c.value)),
    env.DB.prepare('INSERT INTO wallet_syncs (wallet, synced_at) VALUES (?1, ?2) ON CONFLICT(wallet) DO UPDATE SET synced_at = ?2').bind(wallet, syncedAt),
  ])
  return { wallet, syncedAt, coins: coins.map(({ slug, balance, value }) => ({ slug, balance, value })) }
}

async function storedWallet(env: Env, wallet: string) {
  const s = await env.DB.prepare('SELECT synced_at FROM wallet_syncs WHERE wallet = ?').bind(wallet).first<{ synced_at: string }>()
  if (!s || Date.now() - Date.parse(s.synced_at) > WALLET_TTL) {
    try {
      return await syncWallet(env, wallet)
    } catch (e) {
      // 01Resolved unavailable: fall back to the last stored balances
      console.error('wallet sync failed', e)
      if (!s) return { wallet, syncedAt: null, coins: [], error: 'Balances could not be read right now.' }
    }
  }
  const { results } = await env.DB.prepare('SELECT slug, balance, value FROM wallet_holdings WHERE wallet = ? ORDER BY value DESC').bind(wallet).all()
  return { wallet, syncedAt: s!.synced_at, coins: results }
}
