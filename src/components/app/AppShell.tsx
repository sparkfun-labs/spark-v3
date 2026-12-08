import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { Coin } from '../../data/coins'
import { change24h, fmtPrice, fmtUsd, MY_POSITIONS } from '../../lib/market'
import { useLiveCoins } from '../../lib/useLiveCoins'
import { Search, cx } from '../ui'

export function CoinIcon({ coin, size = 'h-9 w-9', className }: { coin: Coin; size?: string; className?: string }) {
  return <img src={coin.image} alt="" className={cx('shrink-0 rounded-full bg-art object-cover', size, className)} />
}

export function KindBadge({ coin }: { coin: Coin }) {
  return coin.kind === 'major' ? (
    <span className="rounded-md bg-surface-hover px-1.5 py-0.5 font-mono text-[10px] text-muted uppercase">Major</span>
  ) : (
    <span className="rounded-md bg-brand/12 px-1.5 py-0.5 font-mono text-[10px] text-brand uppercase">Ownership</span>
  )
}

export function Change({ v, className }: { v: number; className?: string }) {
  return (
    <span className={cx('font-mono tabular-nums', v >= 0 ? 'text-success' : 'text-error', className)}>
      {v >= 0 ? '▲' : '▼'} {Math.abs(v).toFixed(2)}%
    </span>
  )
}

function SearchBox({ coins }: { coins: Coin[] }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    return coins.filter((c) => !t || c.ticker.toLowerCase().includes(t) || c.name.toLowerCase().includes(t)).slice(0, 8)
  }, [q, coins])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const go = (c: Coin) => {
    setOpen(false)
    setQ('')
    input.current?.blur()
    navigate(`/tokens/${c.slug}`)
  }

  return (
    <div className="relative w-full max-w-[560px]">
      <div className="flex h-11 items-center gap-3 rounded-xl border border-line bg-surface px-3.5 focus-within:border-brand/50">
        <Search className="h-4 w-4 text-muted" />
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => e.key === 'Enter' && results[0] && go(results[0])}
          placeholder="Search BTC, SOL, ownership coins…"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        <kbd className="rounded-md border border-line px-1.5 font-mono text-[11px] text-muted">/</kbd>
      </div>
      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-line bg-card p-1.5 shadow-float">
          {results.map((c) => (
            <button key={c.slug} onMouseDown={() => go(c)} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-hover">
              <CoinIcon coin={c} size="h-7 w-7" />
              <span className="font-bold">{c.ticker}</span>
              <span className="truncate text-sm text-muted">{c.name}</span>
              <span className="ml-auto">
                <KindBadge coin={c} />
              </span>
            </button>
          ))}
          {!results.length && <p className="px-3 py-4 text-sm text-muted">Nothing listed for “{q}”. Spark lists majors and vetted ownership coins only.</p>}
        </div>
      )}
    </div>
  )
}

function TickerTape({ coins }: { coins: Coin[] }) {
  const items = coins.filter((c) => c.status === 'trading')
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex h-9 items-center border-t border-line bg-bg/90 text-xs backdrop-blur-xl">
      <div className="marquee relative flex-1 overflow-hidden">
        <div className="marquee-track flex w-max">
          {[...items, ...items].map((c, i) => (
            <Link key={`${c.slug}-${i}`} to={`/tokens/${c.slug}`} className="flex items-center gap-2 px-4 whitespace-nowrap hover:bg-surface-hover">
              <CoinIcon coin={c} size="h-4 w-4" />
              <span className="font-bold">{c.ticker}</span>
              <span className="font-mono tabular-nums">{fmtPrice(c.price)}</span>
              <Change v={change24h(c)} className="text-[11px]" />
            </Link>
          ))}
        </div>
      </div>
      <div className="hidden items-center gap-4 border-l border-line px-4 text-muted md:flex">
        <span className="flex items-center gap-1.5 text-success">
          <span className="h-1.5 w-1.5 rounded-full bg-success" /> Live · Jupiter
        </span>
        <a href="#" className="hover:text-ink">
          Terms
        </a>
        <a href="#" className="hover:text-ink">
          Help
        </a>
      </div>
    </div>
  )
}

export function AppShell() {
  const coins = useLiveCoins()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const portfolio = MY_POSITIONS.reduce((s, p) => s + p.tokens * (coins.find((c) => c.slug === p.slug)?.price ?? 0), 0)

  return (
    <div className="min-h-screen pb-9">
      <header className="sticky top-0 z-50 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="flex h-[64px] items-center gap-4 px-4 md:gap-6 md:px-6">
          <Link to="/" aria-label="Spark home" className="shrink-0">
            <img src="/spark-logo.png" alt="Spark" className="h-6 w-auto" />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {[
              ['all', 'Discover'],
              ['majors', 'Majors'],
              ['ownership', 'Ownership coins'],
              ['raises', 'Raises'],
            ].map(([f, label]) => (
              <Link
                key={f}
                to={f === 'all' ? '/discover' : `/discover?f=${f}`}
                className={cx(
                  'rounded-lg px-3 py-1.5 text-[15px] font-medium transition',
                  pathname === '/discover' && (params.get('f') ?? 'all') === f ? 'text-ink' : 'text-muted hover:text-ink',
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-1 justify-center">
            <SearchBox coins={coins} />
          </div>
          <div className="hidden items-center gap-2 md:flex">
            <div className="rounded-xl border border-line px-3 py-1.5 leading-tight">
              <p className="text-sm font-bold tabular-nums">
                $248.60 <span className="font-normal text-muted">cash</span>
              </p>
              <a href="#" className="text-xs font-bold text-brand">
                Deposit USDC
              </a>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-line py-1.5 pr-1.5 pl-3 leading-tight">
              <div>
                <p className="text-sm font-bold tabular-nums">{fmtUsd(portfolio)}</p>
                <p className="font-mono text-[11px] text-muted">portfolio</p>
              </div>
              <img src="/ideas/builder-1.png" alt="Your profile" className="h-8 w-8 rounded-full object-cover" />
            </div>
          </div>
        </div>
      </header>
      <Outlet context={coins} />
      <TickerTape coins={coins} />
    </div>
  )
}

