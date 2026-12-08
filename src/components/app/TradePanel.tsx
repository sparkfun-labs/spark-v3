import { useEffect, useState } from 'react'
import type { Coin } from '../../data/coins'
import { fmtNum, fmtPrice, fmtUsd, fundamentals, MY_POSITIONS } from '../../lib/market'
import { Check, Shield, cx } from '../ui'

const FEE = 0.001
const CASH = 248.6

function Notice({ onClose }: { onClose: () => void }) {
  return (
    <div className="mt-3 flex items-start gap-2 rounded-xl border border-brand/30 bg-brand/10 p-3 text-xs">
      <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
      <p className="flex-1">Demo: no order was sent. Wallet connection and Jupiter routing come next.</p>
      <button onClick={onClose} className="text-muted hover:text-ink" aria-label="Dismiss">
        ✕
      </button>
    </div>
  )
}

export function TradePanel({ coin }: { coin: Coin }) {
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [amount, setAmount] = useState('')
  const [sent, setSent] = useState(false)
  useEffect(() => {
    setAmount('')
    setSent(false)
  }, [coin.slug, side])

  const position = MY_POSITIONS.find((p) => p.slug === coin.slug)
  const posValue = position ? position.tokens * coin.price : 0
  const usd = parseFloat(amount) || 0
  const tokens = (usd * (1 - FEE)) / coin.price
  const liquidity = coin.liquidity ?? Infinity
  const impact = Math.min(99, (usd / (liquidity / 2 + usd)) * 100)
  const f = fundamentals(coin)
  const max = side === 'buy' ? CASH : posValue
  const presets = side === 'buy' ? [25, 100, 500, 1000] : [0.25, 0.5, 1].map((p) => +(posValue * p).toFixed(2))

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-hover p-1">
        {(['buy', 'sell'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSide(s)}
            className={cx(
              'h-11 rounded-lg text-[15px] font-bold capitalize transition',
              side === s ? (s === 'buy' ? 'bg-success text-white' : 'bg-error text-white') : 'text-muted hover:text-ink',
            )}
          >
            {s}
          </button>
        ))}
      </div>

      <label className="mt-3 flex h-[76px] items-center gap-2 rounded-xl border border-line bg-card px-4 focus-within:border-brand/50">
        <span className="text-3xl font-bold text-muted">$</span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
          placeholder="0"
          className="min-w-0 flex-1 bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:text-muted/60"
        />
        <span className="text-sm text-muted">USD</span>
      </label>

      <div className={cx('mt-2 grid gap-2', presets.length === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
        {presets.map((p, i) => (
          <button
            key={i}
            onClick={() => setAmount(String(p))}
            disabled={side === 'sell' && !position}
            className="h-10 rounded-lg bg-surface-hover text-sm font-bold transition hover:bg-ink/10 disabled:opacity-40"
          >
            {side === 'buy' ? `$${p}` : ['25%', '50%', 'Max'][i]}
          </button>
        ))}
      </div>

      <p className="mt-3 text-sm text-muted">
        {side === 'buy' ? 'Cash' : 'Position'} {fmtUsd(max)}{' '}
        <button onClick={() => setAmount(max.toFixed(2))} className="font-bold text-brand">
          Max
        </button>
      </p>

      {usd > 0 && (
        <div className="mt-3 flex flex-col gap-1.5 rounded-xl bg-card p-3 font-mono text-xs">
          <div className="flex justify-between">
            <span className="text-muted">{side === 'buy' ? 'You receive' : 'You sell'}</span>
            <span>
              ≈ {tokens < 1 ? tokens.toPrecision(3) : fmtNum(tokens)} {coin.ticker}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Price impact</span>
            <span className={impact > 5 ? 'text-error' : impact > 1 ? 'text-brand' : 'text-success'}>{impact < 0.01 ? '<0.01' : impact.toFixed(2)}%</span>
          </div>
          {coin.kind === 'ownership' && side === 'buy' && isFinite(f.pNav) && (
            <div className="flex justify-between">
              <span className="text-muted">Treasury behind it</span>
              <span>{fmtUsd(usd / f.pNav)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted">Fee</span>
            <span>{fmtUsd(usd * FEE)}</span>
          </div>
        </div>
      )}

      {usd > 0 && impact > 5 && (
        <p className="mt-2 text-xs text-error">
          Thin liquidity ({fmtUsd(liquidity)}): this order would move the price by about {impact.toFixed(0)}%. Consider a smaller size.
        </p>
      )}

      <button
        onClick={() => setSent(true)}
        disabled={usd <= 0}
        className={cx(
          'mt-3 h-12 w-full rounded-xl text-[15px] font-bold transition disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-muted',
          side === 'buy' ? 'bg-success text-white hover:brightness-110' : 'bg-error text-white hover:brightness-110',
        )}
      >
        {side === 'buy' ? 'Buy' : 'Sell'} {coin.ticker}
      </button>
      {sent && <Notice onClose={() => setSent(false)} />}

      <p className="mt-3 flex items-center justify-between text-xs text-muted">
        <span className="flex items-center gap-1.5 text-brand">
          <Shield className="h-3.5 w-3.5" /> Fee 0.1% · best route via Jupiter
        </span>
        <span>Self-custody</span>
      </p>
    </div>
  )
}

export function CommitPanel({ coin }: { coin: Coin }) {
  const [amount, setAmount] = useState('')
  const [sent, setSent] = useState(false)
  const usd = parseFloat(amount) || 0
  const pct = Math.min(100, (coin.committed / coin.goal) * 100)
  const over = coin.committed > coin.goal

  return (
    <div className="gradient-border rounded-2xl bg-brand/[0.04] p-4">
      <div className="flex items-center gap-2">
        <span className="live-dot h-2 w-2 rounded-full bg-brand" />
        <span className="font-mono text-[11px] tracking-wider text-brand uppercase">Raise live</span>
      </div>
      <div className="mt-3 flex items-end justify-between">
        <p className="text-2xl font-bold tabular-nums">{fmtUsd(coin.committed)}</p>
        <p className="font-mono text-xs text-muted">goal {fmtUsd(coin.goal)}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-hover">
        <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 font-mono text-[11px] text-muted">
        {pct.toFixed(0)}% · {coin.investors} investors · ICO {fmtPrice(coin.icoPrice)}
      </p>

      <label className="mt-4 flex h-[68px] items-center gap-2 rounded-xl border border-line bg-card px-4 focus-within:border-brand/50">
        <span className="text-2xl font-bold text-muted">$</span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
          placeholder="0"
          className="min-w-0 flex-1 bg-transparent text-2xl font-bold tabular-nums outline-none placeholder:text-muted/60"
        />
        <span className="text-sm text-muted">USDC</span>
      </label>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {[50, 100, 250, 1000].map((p) => (
          <button key={p} onClick={() => setAmount(String(p))} className="h-9 rounded-lg bg-surface-hover text-sm font-bold hover:bg-ink/10">
            ${p}
          </button>
        ))}
      </div>
      {usd > 0 && (
        <p className="mt-3 font-mono text-xs text-muted">
          ≈ {fmtNum(usd / coin.icoPrice)} {coin.ticker} at {fmtPrice(coin.icoPrice)}
          {over && ' · pro-rata if oversubscribed'}
        </p>
      )}
      <button
        onClick={() => setSent(true)}
        disabled={usd <= 0}
        className="bg-brand-gradient mt-3 h-12 w-full rounded-xl text-[15px] font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:bg-none disabled:bg-surface-hover disabled:text-muted"
      >
        Commit to {coin.ticker}
      </button>
      {sent && <Notice onClose={() => setSent(false)} />}
      <ul className="mt-4 flex flex-col gap-2 text-xs text-muted">
        {['Same price for every wallet', 'Funds go to a DAO treasury, not the team', 'Excess refunded pro-rata if oversubscribed', 'Treasury returned if the project is liquidated'].map((t) => (
          <li key={t} className="flex items-center gap-2">
            <Check className="h-3.5 w-3.5 text-success" /> {t}
          </li>
        ))}
      </ul>
    </div>
  )
}
