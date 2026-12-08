import { useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import type { Coin } from '../data/coins'
import { Change, CoinIcon } from '../components/app/AppShell'
import { change24h, fmtNum, fmtPrice, fmtUsd, fmtX, fundamentals, sparkline } from '../lib/market'
import { ArrowRight, Shield, cx } from '../components/ui'

function Sparkline({ coin, className = 'h-8 w-24' }: { coin: Coin; className?: string }) {
  const pts = sparkline(coin)
  if (pts.length < 2) return <span className="text-muted">—</span>
  const min = Math.min(...pts)
  const max = Math.max(...pts)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * 96).toFixed(1)},${(30 - ((p - min) / (max - min || 1)) * 28 - 1).toFixed(1)}`).join(' ')
  const up = pts[pts.length - 1] >= pts[0]
  return (
    <svg viewBox="0 0 96 30" className={className} preserveAspectRatio="none" aria-hidden>
      <path d={d} fill="none" stroke={up ? 'var(--color-success)' : 'var(--color-error)'} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function useCountdown(to?: string) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!to) return ''
  const s = Math.max(0, Math.floor((Date.parse(to) - now) / 1000))
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`
}

export function RaiseBanner({ coin }: { coin: Coin }) {
  const left = useCountdown(coin.raiseEndsAt)
  const pct = Math.min(100, (coin.committed / coin.goal) * 100)
  return (
    <Link
      to={`/tokens/${coin.slug}`}
      className="gradient-border group relative grid gap-5 overflow-hidden rounded-2xl bg-brand/[0.05] p-5 transition hover:bg-brand/[0.08] md:grid-cols-[1fr_320px_auto] md:items-center md:p-6"
    >
      <div className="flex items-center gap-4">
        <CoinIcon coin={coin} size="h-14 w-14" className="rounded-2xl" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="live-dot h-2 w-2 rounded-full bg-brand" />
            <span className="font-mono text-[11px] tracking-wider text-brand uppercase">Raise live · ends in {left}</span>
          </div>
          <p className="mt-1 text-xl font-bold">
            {coin.name} <span className="text-muted">${coin.ticker}</span>
          </p>
          <p className="line-clamp-1 text-sm text-muted">{coin.tagline}</p>
        </div>
      </div>
      <div>
        <div className="flex items-end justify-between">
          <p className="text-xl font-bold tabular-nums">{fmtUsd(coin.committed)}</p>
          <p className="font-mono text-xs text-muted">of {fmtUsd(coin.goal)} · {coin.investors} investors</p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-hover">
          <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 font-mono text-[11px] text-muted">ICO {fmtPrice(coin.icoPrice)} · same price for everyone</p>
      </div>
      <span className="bg-brand-gradient inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white">
        Commit <ArrowRight />
      </span>
    </Link>
  )
}

const TH = 'py-3 font-mono text-[11px] font-medium tracking-wider text-muted uppercase'

function MajorsTable({ coins }: { coins: Coin[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-line bg-surface">
          <tr>
            <th className={cx(TH, 'pl-5 text-left')}>Asset</th>
            <th className={cx(TH, 'text-right')}>Price</th>
            <th className={cx(TH, 'text-right')}>24h</th>
            <th className={cx(TH, 'text-right')}>7d</th>
            <th className={cx(TH, 'text-right')}>Market cap</th>
            <th className={cx(TH, 'text-right')}>Liquidity on Solana</th>
            <th className={cx(TH, 'pr-5 text-right')} />
          </tr>
        </thead>
        <tbody>
          {coins.map((c) => (
            <tr key={c.slug} className="group border-b border-line transition last:border-0 hover:bg-surface">
              <td className="py-3.5 pl-5">
                <Link to={`/tokens/${c.slug}`} className="flex items-center gap-3">
                  <CoinIcon coin={c} />
                  <div>
                    <p className="font-bold">{c.name}</p>
                    <p className="font-mono text-[11px] text-muted">
                      {c.ticker} · {c.category}
                    </p>
                  </div>
                </Link>
              </td>
              <td className="text-right font-mono tabular-nums">{fmtPrice(c.price)}</td>
              <td className="text-right">
                <Change v={change24h(c)} className="text-xs" />
              </td>
              <td>
                <div className="flex justify-end">
                  <Sparkline coin={c} />
                </div>
              </td>
              <td className="text-right font-mono tabular-nums">{fmtUsd(c.price * c.supply)}</td>
              <td className="text-right font-mono text-muted tabular-nums">{c.liquidity ? fmtUsd(c.liquidity) : '—'}</td>
              <td className="pr-5 text-right">
                <Link to={`/tokens/${c.slug}`} className="inline-flex h-8 items-center rounded-lg bg-surface-hover px-3 text-xs font-bold transition group-hover:bg-ink group-hover:text-bg">
                  Invest
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function OwnershipTable({ coins }: { coins: Coin[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[980px] text-sm">
        <thead className="border-b border-line bg-surface">
          <tr>
            <th className={cx(TH, 'pl-5 text-left')}>Coin</th>
            <th className={cx(TH, 'text-right')}>Price</th>
            <th className={cx(TH, 'text-right')}>24h</th>
            <th className={cx(TH, 'text-right')}>7d</th>
            <th className={cx(TH, 'text-right')}>Since ICO</th>
            <th className={cx(TH, 'text-right')}>Market cap</th>
            <th className={cx(TH, 'text-right')}>Treasury</th>
            <th className={cx(TH, 'text-right')} title="Market cap divided by the USDC held in the DAO treasury">
              Price / Treasury
            </th>
            <th className={cx(TH, 'text-right')}>Holders</th>
            <th className={cx(TH, 'pr-5 text-right')} />
          </tr>
        </thead>
        <tbody>
          {coins.map((c) => {
            const f = fundamentals(c)
            return (
              <tr key={c.slug} className="group border-b border-line transition last:border-0 hover:bg-surface">
                <td className="py-3.5 pl-5">
                  <Link to={`/tokens/${c.slug}`} className="flex items-center gap-3">
                    <CoinIcon coin={c} className="rounded-xl" />
                    <div className="min-w-0">
                      <p className="font-bold">{c.name}</p>
                      <p className="font-mono text-[11px] text-muted">
                        ${c.ticker} · {c.category}
                      </p>
                    </div>
                  </Link>
                </td>
                <td className="text-right font-mono tabular-nums">{fmtPrice(c.price)}</td>
                <td className="text-right">
                  <Change v={change24h(c)} className="text-xs" />
                </td>
                <td>
                  <div className="flex justify-end">
                    <Sparkline coin={c} className="h-8 w-20" />
                  </div>
                </td>
                <td className={cx('text-right font-mono tabular-nums', f.sinceIco >= 1 ? 'text-success' : 'text-error')}>{fmtX(f.sinceIco)}</td>
                <td className="text-right font-mono tabular-nums">{fmtUsd(f.mcap)}</td>
                <td className="text-right font-mono tabular-nums">{fmtUsd(c.treasury)}</td>
                <td className="text-right">
                  <span
                    className={cx(
                      'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-xs tabular-nums',
                      f.pNav < 1.5 ? 'bg-success/12 text-success' : f.pNav < 4 ? 'bg-brand/12 text-brand' : 'bg-surface-hover text-muted',
                    )}
                  >
                    {f.pNav < 1.5 && <Shield className="h-3 w-3" />}
                    {fmtX(f.pNav)}
                  </span>
                </td>
                <td className="text-right font-mono text-muted tabular-nums">{fmtNum(c.holders)}</td>
                <td className="pr-5 text-right">
                  <Link to={`/tokens/${c.slug}`} className="inline-flex h-8 items-center rounded-lg bg-surface-hover px-3 text-xs font-bold transition group-hover:bg-brand group-hover:text-white">
                    Invest
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const FILTERS = [
  ['all', 'All'],
  ['majors', 'Majors'],
  ['ownership', 'Ownership coins'],
  ['raises', 'Raises'],
] as const

export default function Discover() {
  const coins = useOutletContext<Coin[]>()
  const [params, setParams] = useSearchParams()
  const f = params.get('f') ?? 'all'
  const majors = coins.filter((c) => c.kind === 'major')
  const ownership = coins.filter((c) => c.kind === 'ownership' && c.status === 'trading')
  const raises = coins.filter((c) => c.status === 'raise')

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2rem,4vw,2.75rem)] leading-none font-bold tracking-tight">Discover</h1>
          <p className="mt-2 text-muted">Only assets worth holding: majors and treasury-backed ownership coins. No memecoins.</p>
        </div>
        <div className="inline-flex rounded-xl border border-line bg-surface p-1">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setParams(key === 'all' ? {} : { f: key })}
              className={cx('rounded-lg px-3.5 py-1.5 text-sm font-bold transition', f === key ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {(f === 'all' || f === 'raises') && raises.length > 0 && (
        <section className="mt-8 flex flex-col gap-3">
          {raises.map((c) => (
            <RaiseBanner key={c.slug} coin={c} />
          ))}
        </section>
      )}

      {(f === 'all' || f === 'majors') && (
        <section className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Majors</h2>
              <p className="text-sm text-muted">The base of any portfolio, held natively on Solana.</p>
            </div>
          </div>
          <MajorsTable coins={majors} />
        </section>
      )}

      {(f === 'all' || f === 'ownership') && (
        <section className="mt-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Ownership coins</h2>
              <p className="text-sm text-muted">Each coin is a claim on a DAO treasury. Spending is decided by markets.</p>
            </div>
            <p className="flex items-center gap-1.5 font-mono text-[11px] text-muted">
              <Shield className="h-3.5 w-3.5 text-success" /> Price / Treasury under 1.5x = close to treasury value
            </p>
          </div>
          <OwnershipTable coins={ownership} />
        </section>
      )}

      {f === 'raises' && raises.length === 0 && <p className="mt-10 text-muted">No raise open right now.</p>}
    </main>
  )
}
