import { Link, Navigate } from 'react-router-dom'
import { cx } from '../../components/ui'
import { ErrorNote } from '../../components/track/bits'
import { CoinIcon, ThemeTag } from '../../components/track/news'
import { fmtNum, fmtPct, fmtPrice, fmtUsd, shortAddr, shortDate, sinceEntry, useApi, useUser, type ProjectRow } from '../../lib/track'

const tone = (v: number | null) => (v == null ? 'text-muted' : v >= 0 ? 'text-success' : 'text-error')

export default function Wallet() {
  const { user } = useUser()
  const { data, error, reload } = useApi<ProjectRow[]>('/api/projects')
  if (!user.follows.length) return <Navigate to="/app/track" replace />

  const coins = (data ?? []).filter((p) => user.follows.includes(p.slug))
  const pos = (s: string) => user.positions?.[s]

  // Totals only count coins where both the amount and the price are known
  let value = 0
  let cost = 0
  let valued = 0
  for (const c of coins) {
    const p = pos(c.slug)
    const price = c.metrics?.price
    if (p?.amount != null && price != null) {
      value += p.amount * price
      valued++
      if (p.entry) cost += p.amount * p.entry
    }
  }
  const entries = coins.map((c) => sinceEntry(c.metrics?.price, pos(c.slug)?.entry)).filter((v): v is number => v != null)
  const since = cost > 0 ? ((value - cost) / cost) * 100 : entries.length ? entries.reduce((a, b) => a + b, 0) / entries.length : null
  const votes = coins.reduce((n, c) => n + (c.liveVotes ?? 0), 0)

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-brand uppercase">
            {user.demo ? 'Demo wallet' : user.wallet ? `Wallet ${shortAddr(user.wallet)}` : 'Watchlist'}
          </p>
          <h1 className="mt-1.5 text-[clamp(2.5rem,6vw,4rem)] leading-none font-bold">My wallet</h1>
        </div>
        <Link to="/app/track" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-surface-hover px-4 text-sm font-bold text-ink transition hover:bg-ink/10">
          Edit coins
        </Link>
      </div>

      {/* Stats */}
      <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="col-span-2 rounded-2xl border border-line bg-card shadow-card p-5 md:col-span-1 md:p-6">
          <p className="text-[clamp(1.75rem,3vw,2.25rem)] leading-none font-bold tabular-nums">{valued ? fmtUsd(value) : '—'}</p>
          <p className="mt-2 text-xs font-medium text-muted uppercase">Total value</p>
          {!valued && data && <p className="mt-1 text-[12.5px] text-muted">Add amounts in Edit coins to see a total.</p>}
        </div>
        <div className="rounded-2xl border border-line bg-card shadow-card p-5 md:p-6">
          <p className={cx('text-[clamp(1.5rem,3vw,2.25rem)] leading-none font-bold tabular-nums', tone(since))}>{fmtPct(since) ?? '—'}</p>
          <p className="mt-2 text-xs font-medium text-muted uppercase">Since your entry</p>
        </div>
        <div className="rounded-2xl border border-line bg-card shadow-card p-5 md:p-6">
          <p className={cx('text-[clamp(1.5rem,3vw,2.25rem)] leading-none font-bold tabular-nums', votes ? 'text-brand' : '')}>{data ? votes : '—'}</p>
          <p className="mt-2 text-xs font-medium text-muted uppercase">Votes open on your coins</p>
        </div>
      </div>

      {error && (
        <div className="mt-5">
          <ErrorNote error={error} retry={reload} />
        </div>
      )}

      {/* Coins */}
      <ul className="mt-4 overflow-hidden rounded-2xl border border-line bg-card shadow-card">
        {!data &&
          !error &&
          user.follows.map((s) => (
            <li key={s} className="border-t border-line p-5 first:border-t-0">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 animate-pulse rounded-full bg-surface" />
                <div className="h-4 w-36 animate-pulse rounded bg-surface" />
              </div>
              <div className="mt-4 h-12 animate-pulse rounded-xl bg-surface" />
            </li>
          ))}
        {coins.map((c) => {
          const p = pos(c.slug)
          const price = c.metrics?.price ?? null
          const se = sinceEntry(price, p?.entry)
          const ch = c.metrics?.change7d ?? null
          const n = c.latestNews
          return (
            <li key={c.slug} className="border-t border-line first:border-t-0">
              <Link to={`/app/p/${c.slug}`} className="flex items-center gap-3 px-4 pt-4 pb-3 transition hover:bg-surface md:px-6 md:pt-5">
                <CoinIcon p={c} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold md:text-[16px]">{c.name}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {p?.amount != null
                      ? `${fmtNum(+p.amount.toFixed(2))} ${c.ticker ?? ''}${price != null ? ` · ${fmtUsd(p.amount * price)}` : ''}`
                      : `Watching${c.ticker ? ` · $${c.ticker}` : ''}`}
                  </p>
                </div>
                <div className="hidden w-24 text-right md:block">
                  <p className={cx('font-mono text-[14px] tabular-nums', tone(ch))}>{fmtPct(ch) ?? '—'}</p>
                  <p className="text-xs font-medium text-muted uppercase">7D</p>
                </div>
                <div className="text-right md:min-w-[150px]">
                  <p className="text-[15px] font-bold tabular-nums md:font-mono md:font-medium">{fmtPrice(price) ?? '—'}</p>
                  <p className={cx('text-[11.5px] whitespace-nowrap tabular-nums md:font-mono md:text-[12px]', tone(se ?? ch))}>
                    {se != null ? `${fmtPct(se)} since entry` : ch != null ? <span className="md:hidden">{fmtPct(ch)} 7D</span> : '—'}
                  </p>
                </div>
              </Link>
              <div className="px-4 pb-4 md:px-6 md:pb-5">
                {n ? (
                  <Link
                    to={`/app/p/${c.slug}#news`}
                    className="group flex items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3 transition hover:border-ink/20"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <ThemeTag theme={n.theme} />
                        {n.date && <span className="text-[12px] text-muted">{shortDate(n.date)}</span>}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[14px] leading-snug text-ink/85">{n.title}</p>
                    </div>
                    <span className="text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden>
                      ›
                    </span>
                  </Link>
                ) : (
                  <p className="rounded-2xl border border-dashed border-line px-3.5 py-3 text-[13px] text-muted">No news in the last 30 days.</p>
                )}
                {p?.entry != null && se != null && (
                  <p className="mt-2 text-[12px] text-muted">
                    Entry {fmtPrice(p.entry)}
                    {p.addedAt && ` · added ${shortDate(p.addedAt)}`}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <nav className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          ['/app/report', 'Weekly report', 'The week across all coins, with sources'],
          ['/app/alerts', 'Alerts', 'Votes, treasury moves, critical posts'],
          ['/app/settings', 'Notifications', 'Email and Telegram, weekly or instant'],
        ].map(([to, t, d]) => (
          <Link key={to} to={to} className="rounded-2xl border border-line bg-card shadow-card px-5 py-4 transition hover:border-ink/20">
            <p className="text-[15px] font-bold">{t} →</p>
            <p className="mt-0.5 text-[13px] text-muted">{d}</p>
          </Link>
        ))}
      </nav>
    </div>
  )
}
