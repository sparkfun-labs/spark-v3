import { useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import type { Coin } from '../data/coins'
import { Change, CoinIcon, KindBadge } from '../components/app/AppShell'
import { PriceChart, type Overlay } from '../components/app/PriceChart'
import { CommitPanel, TradePanel } from '../components/app/TradePanel'
import {
  ago,
  change24h,
  flow,
  fmtNum,
  fmtPct,
  fmtPrice,
  fmtUsd,
  fmtX,
  fundamentals,
  holders,
  MY_POSITIONS,
  RANGES,
  rangeCandles,
  shortAddr,
  swaps,
  type Range,
} from '../lib/market'
import { Globe, Shield, XLogo, cx } from '../components/ui'

/* ---------- Small building blocks ---------- */

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'up' | 'down' }) {
  return (
    <div className="min-w-[104px] rounded-xl bg-surface px-3.5 py-2 text-center">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={cx('mt-0.5 font-bold tabular-nums whitespace-nowrap', tone === 'up' && 'text-success', tone === 'down' && 'text-error')}>{value}</p>
    </div>
  )
}

function Card({ title, children, className, right }: { title?: ReactNode; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-surface p-4', className)}>
      {title && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{title}</h3>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

function Row({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline gap-2 py-1.5 text-sm" title={hint}>
      <span className="text-muted">{label}</span>
      <span className="mb-1 flex-1 border-b border-dotted border-line" />
      <span className="text-right font-medium tabular-nums">{value}</span>
    </div>
  )
}

function CopyAddress({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(value)
        setDone(true)
        setTimeout(() => setDone(false), 1200)
      }}
      className="inline-flex items-center gap-1.5 font-mono text-xs text-muted hover:text-ink"
      title="Copy contract address"
    >
      {shortAddr(value)}
      <span className="text-[10px]">{done ? '✓' : '⧉'}</span>
    </button>
  )
}

/* ---------- Header ---------- */

function TokenHeader({ coin }: { coin: Coin }) {
  const f = fundamentals(coin)
  const ch = change24h(coin)
  const own = coin.kind === 'ownership'
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="flex items-center gap-3">
        <CoinIcon coin={coin} size="h-14 w-14" className={own ? 'rounded-2xl' : ''} />
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{coin.ticker}</h1>
            <KindBadge coin={coin} />
            <span className="flex items-center gap-1 text-muted">
              {coin.socials.website && (
                <a href={coin.socials.website} target="_blank" rel="noreferrer" className="grid h-7 w-7 place-items-center rounded-lg hover:bg-surface-hover hover:text-ink" aria-label="Website">
                  <Globe className="h-4 w-4" />
                </a>
              )}
              {coin.socials.x && (
                <a href={coin.socials.x} target="_blank" rel="noreferrer" className="grid h-7 w-7 place-items-center rounded-lg hover:bg-surface-hover hover:text-ink" aria-label="X">
                  <XLogo className="h-3.5 w-3.5" />
                </a>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted">
            <span>{coin.name}</span>
            <span>·</span>
            <CopyAddress value={coin.mint} />
          </div>
        </div>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <div className="mr-2 text-right">
          <p className="text-xs text-muted">Price</p>
          <p className="text-[28px] leading-none font-bold tabular-nums">{fmtPrice(coin.price)}</p>
        </div>
        <Stat label="Market cap" value={fmtUsd(f.mcap)} />
        {coin.status === 'trading' && <Stat label="24h" value={fmtPct(ch)} tone={ch >= 0 ? 'up' : 'down'} />}
        {own ? (
          <>
            {coin.status === 'trading' && <Stat label="Since ICO" value={fmtX(f.sinceIco)} tone={f.sinceIco >= 1 ? 'up' : 'down'} />}
            <Stat label="Treasury" value={coin.status === 'raise' ? '—' : fmtUsd(coin.treasury)} />
            {coin.status === 'trading' && <Stat label="Price / Treasury" value={fmtX(f.pNav)} />}
            <Stat label="Liquidity" value={coin.liquidity ? fmtUsd(coin.liquidity) : '—'} />
          </>
        ) : (
          <>
            <Stat label="Liquidity" value={coin.liquidity ? fmtUsd(coin.liquidity) : '—'} />
            <Stat label="Supply" value={fmtNum(coin.supply)} />
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- Chart card ---------- */

function ChartCard({ coin }: { coin: Coin }) {
  const [range, setRange] = useState<Range>(coin.kind === 'major' ? '1M' : 'ALL')
  const [type, setType] = useState<'candles' | 'line'>('candles')
  const [mode, setMode] = useState<'price' | 'mcap'>('price')
  const [showIco, setShowIco] = useState(true)
  const [showFloor, setShowFloor] = useState(true)
  const candles = useMemo(() => rangeCandles(coin, range), [coin, range])
  const f = fundamentals(coin)
  const own = coin.kind === 'ownership'

  const overlays: Overlay[] = []
  if (own && showIco) overlays.push({ value: coin.icoPrice, label: `ICO ${fmtPrice(coin.icoPrice * (mode === 'mcap' ? coin.supply : 1))}`, color: '#6b645c' })
  if (own && showFloor && f.navPerToken > 0)
    overlays.push({ value: f.navPerToken, label: `Treasury ${mode === 'mcap' ? fmtUsd(coin.treasury) : fmtPrice(f.navPerToken)}`, color: '#f59122' })

  const btn = (active: boolean) => cx('rounded-md px-2.5 py-1 text-sm font-medium transition', active ? 'bg-surface-hover text-ink' : 'text-muted hover:text-ink')

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-2">
        {(Object.keys(RANGES) as Range[]).map((r) => (
          <button key={r} className={btn(range === r)} onClick={() => setRange(r)}>
            {r}
          </button>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        <button className={btn(type === 'candles')} onClick={() => setType('candles')} aria-label="Candles">
          <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 2v12M12 3v10" />
            <rect x="2.5" y="5" width="3" height="5" fill="currentColor" />
            <rect x="10.5" y="6" width="3" height="4" />
          </svg>
        </button>
        <button className={btn(type === 'line')} onClick={() => setType('line')} aria-label="Line">
          <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M1.5 12 6 7l3 3 5.5-6.5" />
          </svg>
        </button>
        <span className="mx-2 h-5 w-px bg-line" />
        <button className={cx('text-sm font-medium', mode === 'price' ? 'text-brand' : 'text-muted')} onClick={() => setMode('price')}>
          Price
        </button>
        <span className="text-muted">/</span>
        <button className={cx('text-sm font-medium', mode === 'mcap' ? 'text-brand' : 'text-muted')} onClick={() => setMode('mcap')}>
          MCap
        </button>
        {own && (
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setShowIco((v) => !v)} className={cx('flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium', showIco ? 'text-ink' : 'text-muted')}>
              <span className={cx('h-0.5 w-3 rounded', showIco ? 'bg-muted' : 'bg-line')} /> ICO price
            </button>
            <button
              onClick={() => setShowFloor((v) => !v)}
              className={cx('flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium', showFloor ? 'text-ink' : 'text-muted')}
              title="Treasury divided by supply: what each token would get back if the DAO were liquidated"
            >
              <span className={cx('h-0.5 w-3 rounded', showFloor ? 'bg-brand' : 'bg-line')} /> Treasury floor
            </button>
          </div>
        )}
      </div>
      <PriceChart
        candles={candles}
        range={range}
        type={type}
        overlays={overlays}
        multiplier={mode === 'mcap' ? coin.supply : 1}
        name={`${coin.name} · ${range} · Spark`}
      />
    </div>
  )
}

/* ---------- Bottom tabs ---------- */

function HoldersTab({ coin, onlyThesis }: { coin: Coin; onlyThesis: boolean }) {
  const list = holders(coin).filter((h) => !onlyThesis || h.thesis)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="font-mono text-[11px] tracking-wider text-muted uppercase">
          <tr className="border-b border-line">
            <th className="py-2.5 pl-4 text-left font-medium">Investor</th>
            <th className="py-2.5 text-left font-medium">Position</th>
            <th className="py-2.5 text-left font-medium">PnL</th>
            <th className="py-2.5 text-left font-medium">Avg. entry</th>
            <th className="py-2.5 pr-4 text-left font-medium">Thesis</th>
          </tr>
        </thead>
        <tbody>
          {list.map((h) => {
            const value = h.tokens * coin.price
            const pnl = h.tokens * (coin.price - h.avgEntry)
            const pnlPct = (coin.price / h.avgEntry - 1) * 100
            return (
              <tr key={h.address} className="border-b border-line last:border-0 hover:bg-surface">
                <td className="py-3 pl-4">
                  <div className="flex items-center gap-3">
                    {h.avatar ? (
                      <img src={h.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-hover font-mono text-[10px] text-muted">{h.name.slice(0, 2)}</span>
                    )}
                    <div>
                      <p className="flex items-center gap-1.5 font-bold">
                        {h.name}
                        {h.ico && <span className="rounded bg-brand/12 px-1 py-px font-mono text-[9px] text-brand">ICO</span>}
                      </p>
                      <p className="text-xs text-muted">{h.heldDays}d held</p>
                    </div>
                  </div>
                </td>
                <td>
                  <p className="font-mono tabular-nums">{fmtUsd(value)}</p>
                  <p className="text-xs text-muted">
                    {h.tokens < 10 ? h.tokens.toFixed(3) : fmtNum(h.tokens)} {coin.ticker}
                  </p>
                </td>
                <td className={pnl >= 0 ? 'text-success' : 'text-error'}>
                  <p className="font-mono tabular-nums">
                    {pnl >= 0 ? '+' : ''}
                    {fmtUsd(pnl)}
                  </p>
                  <p className="text-xs">{fmtPct(pnlPct)}</p>
                </td>
                <td className="font-mono tabular-nums">{fmtPrice(h.avgEntry)}</td>
                <td className="max-w-[340px] py-3 pr-4">
                  {h.thesis ? (
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 text-xs text-muted">♡ {h.likes}</span>
                      <p className="text-sm">{h.thesis}</p>
                    </div>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ActivityTab({ coin }: { coin: Coin }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="font-mono text-[11px] tracking-wider text-muted uppercase">
          <tr className="border-b border-line">
            <th className="py-2.5 pl-4 text-left font-medium">Type</th>
            <th className="py-2.5 text-right font-medium">Value</th>
            <th className="py-2.5 text-right font-medium">Amount</th>
            <th className="py-2.5 text-right font-medium">Price</th>
            <th className="py-2.5 text-right font-medium">Wallet</th>
            <th className="py-2.5 pr-4 text-right font-medium">Age</th>
          </tr>
        </thead>
        <tbody>
          {swaps(coin).map((s, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              <td className={cx('py-2.5 pl-4 font-bold capitalize', s.side === 'buy' ? 'text-success' : 'text-error')}>{s.side}</td>
              <td className="text-right font-mono tabular-nums">{fmtUsd(s.usd)}</td>
              <td className="text-right font-mono text-muted tabular-nums">{s.tokens < 10 ? s.tokens.toFixed(4) : fmtNum(s.tokens)}</td>
              <td className="text-right font-mono tabular-nums">{fmtPrice(s.price)}</td>
              <td className="text-right font-mono text-muted">{s.who}</td>
              <td className="pr-4 text-right font-mono text-muted">{ago(s.ago)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DecisionsTab({ coin }: { coin: Coin }) {
  if (!coin.proposals.length)
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
        <Shield className="h-6 w-6 text-success" />
        <p className="font-bold">No decision market yet</p>
        <p className="max-w-sm text-sm text-muted">
          {coin.monthlyBudget > 0
            ? `The builder draws a fixed ${fmtUsd(coin.monthlyBudget)}/month. Anything above it needs a decision market to pass.`
            : 'The treasury is untouched. Nothing can be spent without a decision market passing.'}
        </p>
      </div>
    )
  return (
    <div className="flex flex-col gap-3 p-4">
      {coin.proposals.map((p) => {
        const total = (p.pass ?? 0) + (p.fail ?? 0)
        const passPct = total ? ((p.pass ?? 0) / total) * 100 : 50
        return (
          <article key={p.id} className="rounded-xl border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted">{p.id}</span>
              <span
                className={cx(
                  'rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase',
                  p.status === 'passed' ? 'bg-success/12 text-success' : p.status === 'failed' ? 'bg-error/12 text-error' : 'bg-surface-hover text-muted',
                )}
              >
                {p.status}
              </span>
              <span className="ml-auto font-mono text-xs text-muted">{new Date(p.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
            </div>
            <p className="mt-2 font-bold">{p.title}</p>
            <p className="mt-1 text-sm text-muted">{p.summary}</p>
            {total > 0 && (
              <>
                <div className="mt-3 flex h-1.5 overflow-hidden rounded-full">
                  <div className="bg-success" style={{ width: `${passPct}%` }} />
                  <div className="flex-1 bg-error/70" />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-[11px]">
                  <span className="text-success">Pass TWAP {fmtPrice(p.pass!)}</span>
                  <span className="text-error">Fail TWAP {fmtPrice(p.fail!)}</span>
                </div>
              </>
            )}
          </article>
        )
      })}
    </div>
  )
}

function Tabs({ coin }: { coin: Coin }) {
  const own = coin.kind === 'ownership'
  const tabs = [
    ['holders', `Holders (${fmtNum(coin.holders || holders(coin).length)})`],
    ['theses', 'Theses'],
    ['activity', 'Activity'],
    ...(own ? [['decisions', `Decision markets (${coin.proposals.length})`]] : []),
  ] as const
  const [tab, setTab] = useState<string>('holders')
  const [onlyThesis, setOnlyThesis] = useState(false)
  if (coin.status !== 'trading') return null

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-5 border-b border-line px-4">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('-mb-px border-b-2 py-3 text-[15px] font-bold transition', tab === k ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink')}>
            {label}
          </button>
        ))}
        {tab === 'holders' && (
          <label className="ml-auto flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={onlyThesis} onChange={(e) => setOnlyThesis(e.target.checked)} className="accent-[#f59122]" /> With thesis only
          </label>
        )}
      </div>
      {tab === 'holders' && <HoldersTab coin={coin} onlyThesis={onlyThesis} />}
      {tab === 'theses' && (
        <div className="p-4">
          <div className="mb-4 flex gap-2">
            <input placeholder={`Why do you hold ${coin.ticker}? Share your thesis…`} className="h-11 flex-1 rounded-xl border border-line bg-card px-4 text-sm outline-none placeholder:text-muted focus:border-brand/50" />
            <button className="bg-brand-gradient h-11 rounded-xl px-5 text-sm font-bold text-white">Post</button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {holders(coin)
              .filter((h) => h.thesis)
              .map((h) => (
                <article key={h.address} className="rounded-xl border border-line bg-card p-4">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-bold">{h.name}</span>
                    <span className="text-muted">holds {fmtUsd(h.tokens * coin.price)}</span>
                    <span className="ml-auto text-xs text-muted">♡ {h.likes}</span>
                  </div>
                  <p className="mt-2">{h.thesis}</p>
                </article>
              ))}
          </div>
        </div>
      )}
      {tab === 'activity' && <ActivityTab coin={coin} />}
      {tab === 'decisions' && <DecisionsTab coin={coin} />}
    </div>
  )
}

/* ---------- Right column cards ---------- */

function Fundamentals({ coin }: { coin: Coin }) {
  const f = fundamentals(coin)
  const raise = coin.status !== 'trading'
  const downside = (f.navPerToken / coin.price - 1) * 100
  return (
    <Card title="Fundamentals" right={<span className="font-mono text-[11px] text-muted">DAO treasury</span>}>
      {!raise && (
        <div className={cx('mb-3 rounded-xl p-3', downside > -40 ? 'bg-success/10' : 'bg-surface-hover')}>
          <p className="font-mono text-[11px] tracking-wider text-muted uppercase">If liquidated today</p>
          <p className={cx('mt-1 text-xl font-bold tabular-nums', downside > -40 ? 'text-success' : 'text-ink')}>
            {fmtPrice(f.navPerToken)} <span className="text-sm font-medium text-muted">per token · {fmtPct(downside)} vs price</span>
          </p>
        </div>
      )}
      <Row label="Treasury" value={raise ? 'After the raise' : fmtUsd(coin.treasury)} />
      {!raise && <Row label="Price / Treasury" value={fmtX(f.pNav)} hint="Market cap divided by treasury" />}
      <Row label="Monthly budget" value={coin.monthlyBudget > 0 ? fmtUsd(coin.monthlyBudget) : 'None · no team yet'} />
      {!raise && <Row label="Runway" value={isFinite(f.runway) ? `${f.runway.toFixed(1)} months` : 'No spending'} />}
      {!raise && <Row label="Spent since raise" value={`${(f.spent * 100).toFixed(0)}%`} />}
      <Row label="Checkup" value={f.checkup.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} hint="3-month checkup: liquidated if the project does not create value" />
      <Row label="Mint authority" value="DAO multisig" />
      <Row label="Freeze authority" value="None" />
      <div className="mt-3">
        <p className="text-sm text-muted">Founder tokens unlock at</p>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {[2, 4, 8, 16, 32].map((m) => {
            const reached = !raise && f.sinceIco >= m
            return (
              <div key={m} className={cx('rounded-lg py-1.5 text-center font-mono text-xs', reached ? 'bg-brand-gradient text-white' : 'bg-surface-hover text-muted')}>
                {m}x
              </div>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-muted">Of the ICO price, 3-month average, never before 18 months.</p>
      </div>
    </Card>
  )
}

function MarketFacts({ coin }: { coin: Coin }) {
  const wrapper: Record<string, string> = { btc: 'Coinbase (cbBTC), 1:1', eth: 'Wormhole bridge', sol: 'Native' }
  return (
    <Card title="Market">
      <Row label="Market cap" value={fmtUsd(coin.price * coin.supply)} />
      <Row label="Circulating supply" value={`${fmtNum(coin.supply)} ${coin.ticker}`} />
      <Row label="Liquidity on Solana" value={coin.liquidity ? fmtUsd(coin.liquidity) : '—'} />
      <Row label="Custody" value={wrapper[coin.slug] ?? '—'} />
      <Row label="Network" value="Solana" />
      <Row label="Contract" value={<CopyAddress value={coin.mint} />} />
    </Card>
  )
}

function About({ coin }: { coin: Coin }) {
  const [more, setMore] = useState(false)
  return (
    <Card title={`About ${coin.ticker}`}>
      <p className="text-sm">{coin.tagline}</p>
      <div className={cx('mt-2 flex flex-col gap-2 text-sm text-muted', !more && 'line-clamp-3')}>
        {coin.about.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <button onClick={() => setMore((m) => !m)} className="mt-1 text-sm font-bold text-brand">
        {more ? 'Show less' : 'Read more'}
      </button>
      {coin.builders.length > 0 && (
        <p className="mt-3 text-sm">
          <span className="text-muted">Built by </span>
          {coin.builders.map((b, i) => (
            <span key={b.name}>
              {i > 0 && ', '}
              {b.url ? (
                <a href={b.url} target="_blank" rel="noreferrer" className="font-bold hover:text-brand">
                  {b.name}
                </a>
              ) : (
                <b>{b.name}</b>
              )}
            </span>
          ))}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {Object.entries(coin.socials).map(([k, url]) => (
          <a key={k} href={url} target="_blank" rel="noreferrer" className="rounded-lg bg-surface-hover px-3 py-1.5 text-sm font-medium capitalize hover:bg-ink/10">
            {k === 'x' ? 'X / Twitter' : k}
          </a>
        ))}
        {coin.kind === 'ownership' && (
          <a href="#" className="rounded-lg bg-brand/12 px-3 py-1.5 text-sm font-bold text-brand hover:bg-brand/20">
            Research memo
          </a>
        )}
      </div>
    </Card>
  )
}

function Flow({ coin }: { coin: Coin }) {
  const frames = [
    ['1H', 4],
    ['4H', 16],
    ['1D', 96],
    ['1W', 672],
  ] as const
  const [i, setI] = useState(2)
  const fl = flow(coin, frames[i][1])
  const bar = (a: number, b: number) => (a + b ? (a / (a + b)) * 100 : 50)
  return (
    <Card>
      <div className="grid grid-cols-4 gap-1.5">
        {frames.map(([label, steps], k) => {
          const ch = flow(coin, steps).change
          return (
            <button key={label} onClick={() => setI(k)} className={cx('rounded-lg py-1.5 text-center', k === i ? 'bg-surface-hover' : 'hover:bg-surface-hover/60')}>
              <p className="text-xs text-muted">{label}</p>
              <Change v={ch} className="text-xs" />
            </button>
          )
        })}
      </div>
      {[
        [`${fmtNum(fl.buys)} buys`, `${fmtNum(fl.sells)} sells`, bar(fl.buys, fl.sells)],
        [`${fmtUsd(fl.buyVol)} vol.`, `${fmtUsd(fl.sellVol)} vol.`, bar(fl.buyVol, fl.sellVol)],
        [`${fmtNum(fl.buyers)} buyers`, `${fmtNum(fl.sellers)} sellers`, bar(fl.buyers, fl.sellers)],
      ].map(([l, r, pct]) => (
        <div key={l as string} className="mt-3">
          <div className="flex justify-between text-sm font-medium">
            <span>{l}</span>
            <span>{r}</span>
          </div>
          <div className="mt-1.5 flex gap-1">
            <div className="h-1.5 rounded-full bg-success" style={{ width: `${pct}%` }} />
            <div className="h-1.5 flex-1 rounded-full bg-error" />
          </div>
        </div>
      ))}
    </Card>
  )
}

function Positions({ coins }: { coins: Coin[] }) {
  return (
    <Card title={<>Your positions <span className="text-sm font-normal text-muted">{MY_POSITIONS.length}</span></>}>
      <div className="flex flex-col">
        {MY_POSITIONS.map((p) => {
          const c = coins.find((x) => x.slug === p.slug)!
          const value = p.tokens * c.price
          const pnl = (c.price / p.avgEntry - 1) * 100
          return (
            <Link key={p.slug} to={`/tokens/${c.slug}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-hover">
              <CoinIcon coin={c} />
              <div className="min-w-0">
                <p className="font-bold">{c.ticker}</p>
                <p className="truncate text-xs text-muted">
                  {p.tokens < 10 ? p.tokens : fmtNum(p.tokens)} {c.ticker}
                </p>
              </div>
              <div className="ml-auto text-right">
                <p className="font-mono text-sm tabular-nums">{fmtUsd(value)}</p>
                <Change v={pnl} className="text-xs" />
              </div>
            </Link>
          )
        })}
      </div>
    </Card>
  )
}

function RaiseHero({ coin }: { coin: Coin }) {
  const pct = Math.min(100, (coin.committed / coin.goal) * 100)
  const f = fundamentals(coin)
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface p-6">
      <p className="font-mono text-[11px] tracking-wider text-brand uppercase">Initial coin offering</p>
      <h2 className="mt-2 text-3xl font-bold">Back {coin.name} at the same price as everyone.</h2>
      <div className="mt-6 grid gap-3 sm:grid-cols-4">
        {[
          ['ICO price', fmtPrice(coin.icoPrice)],
          ['Valuation (FDV)', fmtUsd(coin.icoPrice * coin.supply)],
          ['Goal', fmtUsd(coin.goal)],
          ['Monthly budget', fmtUsd(coin.monthlyBudget)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-card p-4">
            <p className="text-xs text-muted">{l}</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-surface-hover">
        <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 font-mono text-xs text-muted">
        {fmtUsd(coin.committed)} committed by {coin.investors} investors · runway {(coin.goal / coin.monthlyBudget).toFixed(0)} months · checkup{' '}
        {f.checkup.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
      </p>
    </div>
  )
}

/* ---------- Page ---------- */

export default function Token() {
  const { slug } = useParams()
  const coins = useOutletContext<Coin[]>()
  const coin = coins.find((c) => c.slug === slug)
  if (!coin) return <Navigate to="/discover" replace />
  const own = coin.kind === 'ownership'

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-5 md:px-6">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <TokenHeader coin={coin} />
          {coin.status === 'trading' ? <ChartCard coin={coin} /> : <RaiseHero coin={coin} />}
          <Tabs coin={coin} />
        </div>
        <aside className="flex flex-col gap-4">
          {coin.status === 'trading' ? <TradePanel coin={coin} /> : <CommitPanel coin={coin} />}
          {own ? <Fundamentals coin={coin} /> : <MarketFacts coin={coin} />}
          <About coin={coin} />
          {coin.status === 'trading' && <Flow coin={coin} />}
          <Positions coins={coins} />
        </aside>
      </div>
    </main>
  )
}
