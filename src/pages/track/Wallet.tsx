import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate } from 'react-router-dom'
import { cx } from '../../components/ui'
import { ErrorNote } from '../../components/track/bits'
import { CoinIcon, ThemeTag } from '../../components/track/news'
import { ago, fmtNum, fmtPct, fmtPrice, fmtUsd, isSold, shortAddr, shortDate, useApi, useHoldings, useUser, type ProjectRow } from '../../lib/track'

const tone = (v: number | null) => (v == null ? 'text-muted' : v >= 0 ? 'text-success' : 'text-error')

type Slice = { p: ProjectRow; value: number; manual: boolean }

export default function Wallet() {
  const { user, toggle, update } = useUser()
  const { data, error, reload } = useApi<ProjectRow[]>('/api/projects')
  const wallets = user.demo ? [] : (user.wallets ?? [])
  const holdings = useHoldings(wallets)
  const [open, setOpen] = useState(false)
  if (!user.follows.length) return <Navigate to="/app/track" replace />

  const coins = (data ?? []).filter((p) => user.follows.includes(p.slug))
  // Only once every wallet has answered: a failed sync must not look like a sale
  const synced0 = wallets.length > 0 && !!holdings.data && !holdings.error && !holdings.data.some((w) => w.error)
  const sold = synced0 ? coins.filter((p) => isSold(user.positions?.[p.slug], !!holdings.bySlug[p.slug])) : []
  const isGone = (s: string) => sold.some((p) => p.slug === s)
  // Coins found in a wallet use the live balance; coins picked by hand use the typed amount
  const amountOf = (s: string) => (isGone(s) ? null : (holdings.bySlug[s]?.balance ?? user.positions?.[s]?.amount ?? null))
  // An amount typed by hand, not read from a wallet: shown as such, so it is never mistaken for a balance
  // (decided only once the wallets have answered: until then every amount would look typed)
  const isManual = (s: string) => (!wallets.length || !!holdings.data) && !holdings.bySlug[s] && !isGone(s) && user.positions?.[s]?.amount != null && user.positions[s].amount! > 0
  // Today's price when Spark has it, otherwise the dollar value 01Resolved gives for the wallet balance
  const valueOf = (p: ProjectRow) => {
    const a = amountOf(p.slug)
    const price = p.metrics?.price
    return a != null && price != null ? a * price : (holdings.bySlug[p.slug]?.value ?? null)
  }

  const slices: Slice[] = coins
    .map((p) => ({ p, value: valueOf(p) ?? 0, manual: isManual(p.slug) }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)
  const total = slices.reduce((n, s) => n + s.value, 0)
  const typed = slices.reduce((n, s) => n + (s.manual ? s.value : 0), 0)
  const stopSold = () => {
    const gone = new Set(sold.map((p) => p.slug))
    update({
      follows: user.follows.filter((s) => !gone.has(s)),
      positions: Object.fromEntries(Object.entries(user.positions ?? {}).filter(([s]) => !gone.has(s))),
    })
  }

  // Coins bought since the coins were picked: offered, never added silently
  const newcomers = (data ?? []).filter((p) => holdings.bySlug[p.slug] && !user.follows.includes(p.slug))
  const synced = holdings.data
    ?.map((w) => w.syncedAt)
    .filter(Boolean)
    .sort()[0]

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-brand uppercase">
            {user.demo ? 'Demo wallet' : wallets.length > 1 ? `${wallets.length} wallets` : wallets[0] ? `Wallet ${shortAddr(wallets[0])}` : 'Watchlist'}
          </p>
          <h1 className="mt-1.5 text-[clamp(2.5rem,6vw,4rem)] leading-none font-bold">My wallet</h1>
        </div>
        <Link
          to="/app/track"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-surface-hover px-4 text-sm font-bold text-ink transition hover:bg-ink/10"
        >
          Edit coins
        </Link>
      </div>

      {/* Total value: opens the allocation */}
      <button
        onClick={() => total > 0 && setOpen(true)}
        disabled={!total}
        className="group mt-7 flex w-full items-end justify-between gap-4 rounded-2xl border border-line bg-card p-5 text-left shadow-card transition enabled:hover:border-ink/20 md:p-6"
      >
        <div>
          <p className="text-[clamp(1.75rem,3vw,2.25rem)] leading-none font-bold tabular-nums">{total ? fmtUsd(total) : '—'}</p>
          <p className="mt-2 text-xs font-medium text-muted uppercase">Total value</p>
          {typed > 0 && wallets.length > 0 && <p className="mt-1 text-[12.5px] text-muted">Includes {fmtUsd(typed)} typed by hand</p>}
          {!total && data && <p className="mt-1 text-[12.5px] text-muted">Add a wallet or type amounts in Edit coins to see a total.</p>}
        </div>
        <div className="text-right">
          {total > 0 && <p className="text-[14px] font-bold text-brand group-hover:underline">See allocation →</p>}
          {wallets.length > 0 && (
            <p className="mt-1 text-[12.5px] text-muted">
              {holdings.loading && !holdings.data ? 'Syncing balances…' : synced ? `Balances synced ${ago(synced)}` : ''}
            </p>
          )}
        </div>
      </button>

      {(error || holdings.error) && (
        <div className="mt-5">
          <ErrorNote error={(error ?? holdings.error)!} retry={error ? reload : holdings.reload} />
        </div>
      )}

      {sold.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface px-4 py-3 text-[14px]">
          <span className="min-w-0 flex-1 text-ink/85">
            No longer in your wallets: {sold.map((p) => p.name).join(', ')}
          </span>
          <button onClick={stopSold} className="shrink-0 font-bold text-brand hover:underline">
            Stop tracking {sold.length > 1 ? `these ${sold.length}` : 'it'}
          </button>
        </div>
      )}

      {newcomers.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-brand/30 bg-brand/5 px-4 py-3 text-[14px]">
          <span className="text-ink/85">New in your wallets:</span>
          {newcomers.map((p) => (
            <button key={p.slug} onClick={() => toggle(p.slug)} className="inline-flex items-center gap-1.5 font-bold text-brand hover:underline">
              + {p.name}
            </button>
          ))}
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
          const amount = amountOf(c.slug)
          const price = c.metrics?.price ?? null
          const ch = c.metrics?.change7d ?? null
          const n = c.latestNews
          return (
            <li key={c.slug} className="border-t border-line first:border-t-0">
              <Link to={`/app/p/${c.slug}`} className="flex items-center gap-3 px-4 pt-4 pb-3 transition hover:bg-surface md:px-6 md:pt-5">
                <CoinIcon p={c} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold md:text-[16px]">{c.name}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {isGone(c.slug)
                      ? 'No longer in your wallets'
                      : amount != null
                        ? `${fmtNum(+amount.toFixed(2))} ${c.ticker ?? ''}${valueOf(c) != null ? ` · ${fmtUsd(valueOf(c))}` : ''}${isManual(c.slug) ? ' · typed by hand' : ''}`
                        : `Watching${c.ticker ? ` · $${c.ticker}` : ''}`}
                  </p>
                </div>
                <div className="text-right md:min-w-[150px]">
                  <p className="text-[15px] font-bold tabular-nums md:font-mono md:font-medium">{fmtPrice(price) ?? '—'}</p>
                  <p className={cx('text-[11.5px] whitespace-nowrap tabular-nums md:font-mono md:text-[12px]', tone(ch))}>
                    {ch != null ? `${fmtPct(ch)} 7D` : '—'}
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
          <Link key={to} to={to} className="rounded-2xl border border-line bg-card px-5 py-4 shadow-card transition hover:border-ink/20">
            <p className="text-[15px] font-bold">{t} →</p>
            <p className="mt-0.5 text-[13px] text-muted">{d}</p>
          </Link>
        ))}
      </nav>

      {open && <Allocation slices={slices} total={total} onClose={() => setOpen(false)} />}
    </div>
  )
}

/** Share of each coin in the wallet's dollar value: one sorted bar per coin, one hue, names and values written out */
function Allocation({ slices, total, onClose }: { slices: Slice[]; total: number; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  const max = slices[0]?.value ?? 1
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal aria-label="Wallet allocation">
      <div className="fade absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="sheet relative max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-5 pb-8 shadow-card md:max-w-[560px] md:rounded-2xl md:p-7">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15 md:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted uppercase">Allocation</p>
            <p className="mt-1.5 text-[clamp(1.75rem,3vw,2.25rem)] leading-none font-bold tabular-nums">{fmtUsd(total)}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-hover text-ink transition hover:bg-ink/10"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <table className="mt-6 w-full border-separate border-spacing-y-1 text-[14px]">
          <caption className="sr-only">Share of each coin in the total value, in percent and dollars</caption>
          <thead className="sr-only">
            <tr>
              <th>Coin</th>
              <th>Share</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {slices.map(({ p, value, manual }) => {
              const pct = (value / total) * 100
              return (
                <tr key={p.slug} className="group">
                  <td className="rounded-l-xl py-2 pr-3 pl-2 align-top transition group-hover:bg-surface">
                    <div className="flex items-center gap-2.5">
                      <CoinIcon p={p} size={28} />
                      <span className="truncate font-bold">{p.name}</span>
                      {manual && <span className="shrink-0 text-[12px] text-muted">typed by hand</span>}
                    </div>
                    {/* Bar length is relative to the largest coin; the track is the full width */}
                    <div className="mt-2 ml-[38px] h-2 overflow-hidden rounded-full bg-surface-hover" aria-hidden>
                      <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />
                    </div>
                  </td>
                  <td className="w-16 py-2 text-right align-top font-mono font-bold tabular-nums transition group-hover:bg-surface">
                    {pct < 0.1 ? '<0.1' : pct.toFixed(1)}%
                  </td>
                  <td className="w-28 rounded-r-xl py-2 pr-2 text-right align-top font-mono text-muted tabular-nums transition group-hover:bg-surface">
                    {fmtUsd(value)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="mt-4 text-[12.5px] text-muted">Value at today's price. Coins without an amount are left out; amounts typed by hand are marked.</p>
      </div>
    </div>,
    document.body,
  )
}
