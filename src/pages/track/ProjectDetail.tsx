import { Suspense, lazy, useState } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../components/ui'
import { Card, Delta, Empty, ErrorNote, LineChart, Loading, Sourced, V } from '../../components/track/bits'
import type { PriceRow } from '../../components/track/PriceNavChart'

// The chart library is only loaded on a project page
const PriceNavChart = lazy(() => import('../../components/track/PriceNavChart').then((m) => ({ default: m.PriceNavChart })))
import {
  NA,
  SOURCES,
  THEMES,
  ago,
  fmtDate,
  fmtNum,
  fmtPrice,
  fmtUsd,
  useApi,
  type Alert,
  type Fact,
  type News,
  type Item,
  type Summary,
  type Theme,
} from '../../lib/track'

export type Detail = {
  project: {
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
    status: string
    icoPrice: number | null
  }
  metrics: Record<string, any> | null
  chart: [string, number | null, number | null, number | null, number | null][] | null
  /** Daily prices from CoinGecko, oldest first */
  prices?: PriceRow[]
  /** NAV per token from 01Resolved since the ICO, one value per day */
  navHistory?: [string, number][]
  proposals: { pubkey: string; title: string; status: string; result: string | null; created_at: string; ends_at: string | null; volume: number | null; traders: number | null; spread: number | null; threshold: number | null }[]
  conviction: { day: string; lt_supply_pct: number | null; quality_holders: number | null; tracked_holders: number; method: string; detail: Record<string, any> }[]
  summary: Summary | null
  news: News[]
  facts: Fact[]
  holders7d: number | null
  firstSnapshot: string | null
  liveVotes: number
  alerts: Alert[]
  tranches: { order: number; tokens: number; multiplier: number; priceThreshold: string; state: string; cliff?: { timestamp?: number; passed?: boolean; daysRemaining?: number } }[] | null
  performancePackage: { totalInPackage: number; locked: number; claimed: number; claimableNow: number; cliff?: { date?: string; daysRemaining?: number } } | null
  treasury: { total: string | null; assets: { symbol: string | null; mint: string; amount: number | null; value: number | null; image: string | null }[] } | null
  revenues: { period: string; revenue: string }[] | null
  expenses: { period: string; expense: string }[] | null
  growth: { status: string } | null
  distribution: { categories: { allocation: string; percentage: string }[] } | null
  cross: { day: string; scanned: number; tokens: { symbol: string; mint: string; holders: number; value_usd: number | null; watched: number; category: string | null }[] } | null
  sources7d: { source: string; n: number; kept: number }[]
}

export function LevelDetail({ data }: { data: Detail }) {
  const s = data.summary
  return (
    <div className="space-y-6">
      {s && s.themes.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {s.themes.map((t) => (
            <Card key={t.theme} title={THEMES[t.theme as Theme] ?? t.theme}>
              <ul className="space-y-3 text-[14px] leading-relaxed">
                {t.points.map((l, i) => (
                  <li key={i}>
                    <Sourced line={l} facts={s.facts} />
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}


      <div className="grid gap-6 lg:grid-cols-2">
        <TreasuryCard data={data} />
        <ConvictionCard data={data} />
        <TeamCard data={data} />
        <CrossCard data={data} />
        <RevenueCard data={data} />
      </div>
    </div>
  )
}

/** Price against NAV per token, shown on the project page itself */
export function PriceChart({ data }: { data: Detail }) {
  const chart = (data.chart ?? []).filter((c) => c[1] != null)
  const navPoints = chart.filter((c) => c[2] != null)
  if (data.project.kind !== 'ownership') return null
  // CoinGecko prices with the 01Resolved NAV over them; the 01Resolved chart until prices are collected
  if (data.prices && data.prices.length > 1)
    return (
      <Card title="Price and NAV per token" aside="CoinGecko · 01Resolved">
        <Suspense fallback={<div className="h-[420px] animate-pulse rounded-xl bg-surface md:h-[480px]" />}>
          <PriceNavChart prices={data.prices} nav={data.navHistory ?? []} ticker={data.project.ticker} />
        </Suspense>
      </Card>
    )
  if (!chart.length) return null
  return (
    <Card title="Price and NAV per token" aside="3 months · 01Resolved">
      <LineChart
        format={(v) => fmtPrice(v) ?? ''}
        series={[
          { name: 'Price', color: '#f59122', points: chart.map((c) => [Date.parse(c[0]), c[1] as number]) },
          { name: 'NAV / token', color: '#00b078', dashed: true, points: navPoints.map((c) => [Date.parse(c[0]), c[2] as number]) },
        ]}
      />
      <p className="mt-3 text-xs text-muted">
        Above the green line, the token trades for more than its share of the treasury. Below it, the treasury is worth more than the price: that is the
        protection if the project is liquidated.
      </p>
    </Card>
  )
}

function TreasuryCard({ data }: { data: Detail }) {
  const m = data.metrics
  if (data.project.kind === 'dao') return null
  const drawn = m?.allowance_drawn
  const total = m?.monthly_allowance
  return (
    <Card title="Treasury and allowance" aside={data.treasury?.total ? `total ${fmtUsd(Number(data.treasury.total))} incl. LP` : undefined}>
      {total != null && (
        <div className="mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted">This month’s allowance</span>
            <span className="font-mono tabular-nums">
              {fmtUsd(drawn) ?? '—'} / {fmtUsd(total)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-hover">
            <div className="bg-brand-gradient text-white h-full" style={{ width: `${Math.min(100, ((drawn ?? 0) / total) * 100)}%` }} />
          </div>
          {m?.allowance_renews_at && <p className="mt-1 text-xs text-muted">Renews on {fmtDate(m.allowance_renews_at)}</p>}
        </div>
      )}
      {data.treasury?.assets.some((a) => (a.value ?? 0) >= 1) ? (
        <ul className="divide-y divide-line text-sm">
          {data.treasury.assets.filter((a) => (a.value ?? 0) >= 1).map((a) => (
            <li key={a.mint} className="flex items-center gap-2.5 py-2">
              {a.image ? <img src={a.image} alt="" className="h-5 w-5 rounded-full" /> : <span className="h-5 w-5 rounded-full bg-surface-hover" />}
              <span className="font-medium">{a.symbol ?? a.mint.slice(0, 6)}</span>
              <span className="ml-auto font-mono text-muted tabular-nums">{a.amount != null ? a.amount.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—'}</span>
              <span className="w-24 text-right font-mono tabular-nums">
                <V v={fmtUsd(a.value)} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Treasury breakdown: {NA}.</Empty>
      )}
    </Card>
  )
}

function ConvictionCard({ data }: { data: Detail }) {
  const c = data.conviction[0]
  if (!data.project.enabled) return null
  const d = c?.detail ?? {}
  const history = [...data.conviction].reverse().filter((x) => x.lt_supply_pct != null)
  return (
    <Card title="Holder conviction" aside="score per project, never per wallet">
      {!c ? (
        <Empty>The first holder snapshot has not been taken yet.</Empty>
      ) : (
        <>
          <div className="flex items-end gap-6">
            <div>
              <p className="text-[34px] leading-none font-bold tabular-nums">
                <V v={c.lt_supply_pct != null ? `${c.lt_supply_pct.toFixed(1)}%` : null} />
              </p>
              <p className="mt-1 text-sm text-muted">of non-protocol supply held by long-term holders</p>
            </div>
            <div className="text-sm">
              <p>
                <b className="tabular-nums">{c.quality_holders ?? '—'}</b> <span className="text-muted">quality holders</span>
              </p>
              <p className="mt-0.5">
                <span className="text-muted">30d: </span>
                {d.trend30d != null ? <Delta v={d.trend30d} suffix=" pts" /> : <span className="text-muted">in {Math.max(0, 30 - (d.historyDays ?? 0))} days</span>}
              </p>
            </div>
          </div>
          {history.length > 1 && (
            <div className="mt-4">
              <LineChart format={(v) => `${v.toFixed(0)}%`} height={120} series={[{ name: 'Conviction', color: '#f59122', points: history.map((h) => [Date.parse(h.day), h.lt_supply_pct as number]) }]} />
            </div>
          )}
          <ul className="mt-4 space-y-1 text-[13px] text-muted">
            <li>
              Method:{' '}
              {c.method === 'snapshots'
                ? 'holders present 30 days ago who kept at least 80% of their position.'
                : `interim, ICO participants who still hold the token (${d.icoStillHolding ?? '?'} of ${d.icoWallets ?? '?'}). Switches to daily snapshots after 30 days of history.`}
            </li>
            {d.peakMultiple != null && (
              <li>
                Peak: {d.peakMultiple}x the ICO price{d.first2xAt ? `, first 2x on ${fmtDate(d.first2xAt)}` : ', never reached 2x'}.
              </li>
            )}
            <li>
              {fmtNum(c.tracked_holders)} largest holders tracked ({d.trackedSupplyPct ?? '?'}% of adjusted supply). Limitation: one person with several wallets
              counts several times.
            </li>
          </ul>
        </>
      )}
    </Card>
  )
}

/** Created on chain but its decision market never opened (often relaunched later under the same title) */
const neverLive = (x: Detail['proposals'][number]) => x.status === 'initiated'

/** Latest decision markets, newest first */
export function ProposalList({ proposals, compact }: { proposals: Detail['proposals']; compact?: boolean }) {
  return (
    <>
      {!proposals.length ? (
        <Empty>No recent proposal.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {proposals.map((x) => (
            <li key={x.pubkey} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-start gap-2">
                <span
                  className={cx(
                    'mt-px inline-flex shrink-0 items-center rounded-full border border-line px-2 py-1 text-xs leading-none font-medium uppercase',
                    x.status === 'live' ? 'bg-brand/10 text-brand-dark' : neverLive(x) ? 'border-dashed bg-transparent text-muted' : x.result === 'approved' ? 'bg-success/10 text-success' : x.result === 'rejected' ? 'bg-error/10 text-error' : 'bg-surface-hover text-muted',
                  )}
                >
                  {x.status === 'live' ? 'live' : x.result === 'approved' ? 'passed' : x.result === 'rejected' ? 'failed' : neverLive(x) ? 'never live' : x.status}
                </span>
                <a href={`https://solscan.io/account/${x.pubkey}`} target="_blank" rel="noreferrer" className={cx('text-[15px] leading-snug font-bold hover:underline', neverLive(x) && 'text-muted')}>
                  {x.title}
                </a>
              </div>
              {!compact && (
                <p className="mt-1.5 font-mono text-[12px] text-muted">
                  {neverLive(x) ? (
                    `Initiated ${fmtDate(x.created_at)} · never went live: no vote, no trading`
                  ) : (
                    <>
                      {x.status === 'live' ? `closes ${fmtDate(x.ends_at, true)}` : fmtDate(x.ends_at)} · {fmtUsd(x.volume) ?? '—'} · {x.traders ?? '—'}{' '}
                      {x.traders === 1 ? 'trader' : 'traders'}
                      {x.spread != null && ` · pass/fail spread ${x.spread.toFixed(1)}%`}
                    </>
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function TeamCard({ data }: { data: Detail }) {
  const t = data.tranches
  const pkg = data.performancePackage
  if (!t?.length && !pkg) return null
  const price = data.metrics?.price as number | null
  return (
    <Card title="Team tranches" aside="unlocked only if the price holds">
      {t?.length ? (
        <div className="flex h-28 gap-2">
          {t.map((x) => {
            const threshold = Number(x.priceThreshold)
            const progress = price ? Math.min(1, price / threshold) : 0
            return (
              <div key={x.order} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="font-mono text-[10px] text-muted">{fmtPrice(threshold)}</span>
                <div className="relative w-full flex-1 overflow-hidden rounded-md bg-surface-hover">
                  <div className={cx('absolute inset-x-0 bottom-0', x.state === 'unlocked' ? 'bg-success' : 'bg-brand-gradient text-white opacity-80')} style={{ height: `${x.state === 'unlocked' ? 100 : progress * 100}%` }} />
                </div>
                <span className="font-mono text-[11px] font-medium">{x.multiplier}x</span>
              </div>
            )
          })}
        </div>
      ) : null}
      {pkg && (
        <p className="mt-3 text-[13px] text-muted">
          {fmtNum(Math.round(pkg.locked))} of {fmtNum(Math.round(pkg.totalInPackage))} tokens locked
          {pkg.cliff?.date && `, nothing before ${fmtDate(pkg.cliff.date)}`}
          {pkg.cliff?.daysRemaining != null && ` (${pkg.cliff.daysRemaining} days)`}.
        </p>
      )}
    </Card>
  )
}

function CrossCard({ data }: { data: Detail }) {
  if (!data.project.enabled) return null
  const c = data.cross
  return (
    <Card title="What large holders also hold" aside={c ? `${c.scanned} wallets · Helius · ${fmtDate(c.day)}` : 'Helius'}>
      {!c || !c.tokens.length ? (
        <Empty>Analysis in progress: the 200 largest holders are read once a day.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-x-6 text-sm">
          {c.tokens.slice(0, 12).map((t) => (
            <li key={t.mint} className="flex items-center gap-2 border-b border-line py-1.5">
              <span className={cx('font-medium', t.watched ? 'text-brand' : '')}>{t.symbol}</span>
              {t.watched ? <span className="rounded bg-brand/12 px-1 font-mono text-[9px] text-brand uppercase">{t.category ?? 'watched'}</span> : null}
              <span className="ml-auto font-mono text-xs text-muted tabular-nums">{t.holders} {t.holders === 1 ? 'wallet' : 'wallets'}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">HYPE and ZEC are not native to Solana: only their bridged versions are visible, so the signal is partial.</p>
    </Card>
  )
}

function RevenueCard({ data }: { data: Detail }) {
  if (data.project.kind === 'dao') return null
  // 01Resolved returns 0 for months with nothing published: shown as missing, not as zero
  const rev = (data.revenues ?? []).filter((r) => Number(r.revenue) > 0)
  const exp = (data.expenses ?? []).filter((e) => Number(e.expense) > 0)
  const months = [...new Set([...rev.map((r) => r.period), ...exp.map((e) => e.period)])].sort().slice(-6)
  return (
    <Card title="Revenue and expenses" aside="monthly · 01Resolved">
      {!months.length ? (
        <Empty>Revenue and expenses: {NA} (nothing published on 01Resolved).</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left font-mono text-[10.5px] tracking-wider text-muted uppercase">
              <th className="pb-2 font-normal">Month</th>
              <th className="pb-2 text-right font-normal">Revenue</th>
              <th className="pb-2 text-right font-normal">Expenses</th>
            </tr>
          </thead>
          <tbody>
            {months.map((mo) => {
              const r = rev.find((x) => x.period === mo)
              const e = exp.find((x) => x.period === mo)
              return (
                <tr key={mo} className="border-t border-line">
                  <td className="py-1.5">{new Date(mo).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">
                    <V v={r ? fmtUsd(Number(r.revenue)) : null} />
                  </td>
                  <td className="py-1.5 text-right font-mono tabular-nums">
                    <V v={e ? fmtUsd(Number(e.expense)) : null} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {data.growth && data.growth.status !== 'available' && <p className="mt-3 text-xs text-muted">Usage (users, volume): {NA}, the project does not publish a Growth Feed.</p>}
    </Card>
  )
}

/* ---------- Level 3 ---------- */

export function LevelSources({ slug, counts, enabled }: { slug: string; counts: Detail['sources7d']; enabled: boolean }) {
  const [source, setSource] = useState('')
  const [theme, setTheme] = useState('')
  const [noise, setNoise] = useState(false)
  const qs = new URLSearchParams({ ...(source && { source }), ...(theme && { theme }), ...(noise && { noise: '1' }) }).toString()
  const { data, loading, error, reload } = useApi<Item[]>(`/api/projects/${slug}/items${qs ? `?${qs}` : ''}`)
  const total = counts.reduce((s, c) => s + c.n, 0)
  const kept = counts.reduce((s, c) => s + c.kept, 0)

  return (
    <div className="space-y-4">
      {!enabled && <Empty>X and Telegram collection is for fully tracked projects only. Only governance events appear here.</Empty>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select value={source} onChange={(e) => setSource(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2.5">
          <option value="">All sources</option>
          {Object.entries(SOURCES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select value={theme} onChange={(e) => setTheme(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2.5">
          <option value="">All themes</option>
          {Object.entries(THEMES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" checked={noise} onChange={(e) => setNoise(e.target.checked)} className="accent-brand" />
          Show filtered noise
        </label>
        <span className="ml-auto font-mono text-xs text-muted">
          7d: {kept} kept of {total} collected
        </span>
      </div>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data?.length ? (
        <Empty>Nothing for these filters.</Empty>
      ) : (
        <ul className="space-y-2.5">
          {data.map((i) => (
            <li key={i.id} className={cx('rounded-xl border border-line bg-card shadow-card px-4 py-3', i.critical ? 'border-error/40' : '')}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10.5px] tracking-wide text-muted uppercase">
                <span className="text-ink">{SOURCES[i.source] ?? i.source}</span>
                {i.author && <span className="normal-case">· {i.source.startsWith('x_') ? '@' : ''}{i.author}</span>}
                <span>· {ago(i.ts)}</span>
                {i.theme && <span className="rounded bg-surface-hover px-1.5 py-0.5">{THEMES[i.theme]}</span>}
                {i.noise && <span className="rounded bg-error/10 px-1.5 py-0.5 text-error">filtered: {i.noise}</span>}
                {i.score != null && <span className="ml-auto">score {i.score.toFixed(2)}</span>}
              </div>
              <p className="mt-1.5 text-[14px] leading-relaxed break-words whitespace-pre-line">{i.text}</p>
              {i.source.startsWith('x_') && (
                <p className="mt-1 font-mono text-[11px] text-muted">
                  {i.meta.likes ?? 0} likes · {i.meta.retweets ?? 0} RT · {i.meta.replies ?? 0} replies
                </p>
              )}
              {i.url && (
                <a href={i.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-brand">
                  Open ↗
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        <Link to="/app/report" className="font-bold text-brand">
          Weekly report
        </Link>{' '}
        · every sentence in the summaries points to one of these items or to a 01Resolved figure.
      </p>
    </div>
  )
}
