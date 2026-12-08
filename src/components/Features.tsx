import type { ReactNode } from 'react'
import { Check, Cross, Eyebrow, Reveal, Scale, Search, Shield, Sparkle, cx } from './ui'

/* ---------- Mini illustrations for each feature card ---------- */

const ResearchArt = () => (
  <div className="rounded-xl border border-line bg-card p-3 text-[11px] shadow-card">
    <div className="flex items-center gap-2">
      <Search className="h-3.5 w-3.5 text-brand" />
      <span className="font-mono text-[10px] tracking-wider text-muted uppercase">Memo · COPE</span>
    </div>
    {['Market size', 'Team track record', 'Token terms', 'Runway plan'].map((t) => (
      <div key={t} className="mt-2 flex items-center gap-2">
        <span className="grid h-4 w-4 place-items-center rounded-full bg-success/15 text-success">
          <Check className="h-2.5 w-2.5" />
        </span>
        <span>{t}</span>
      </div>
    ))}
  </div>
)

const TreasuryArt = () => (
  <div className="rounded-xl border border-line bg-card p-3 text-[11px] shadow-card">
    <div className="flex justify-between font-mono text-[10px] text-muted uppercase">
      <span>Treasury</span>
      <span>DAO multisig</span>
    </div>
    <p className="mt-1 text-lg font-bold tabular-nums">$46,787</p>
    <div className="mt-2 flex h-2 overflow-hidden rounded-full">
      <div className="bg-brand-gradient w-[78%]" />
      <div className="flex-1 bg-surface-hover" />
    </div>
    <div className="mt-1.5 flex justify-between font-mono text-[10px]">
      <span className="text-brand">78% untouched</span>
      <span className="text-muted">budget 22%</span>
    </div>
  </div>
)

const MarketArt = () => (
  <div className="flex items-end gap-2 rounded-xl border border-line bg-card p-3 shadow-card">
    {[
      { l: 'Pass', v: 0.0124, h: 'h-16', c: 'bg-success' },
      { l: 'Fail', v: 0.0098, h: 'h-11', c: 'bg-error/70' },
    ].map((b) => (
      <div key={b.l} className="flex flex-1 flex-col items-center gap-1.5">
        <span className="font-mono text-[10px] tabular-nums">${b.v}</span>
        <div className={cx('w-full rounded-md', b.h, b.c)} />
        <span className="font-mono text-[10px] text-muted uppercase">{b.l}</span>
      </div>
    ))}
  </div>
)

const PriceArt = () => (
  <div className="rounded-xl border border-line bg-card p-3 shadow-card">
    <div className="flex items-center justify-between font-mono text-[10px] text-muted uppercase">
      <span>ICO price</span>
      <span>every wallet</span>
    </div>
    <div className="mt-2 flex -space-x-2">
      {[1, 2, 3, 4].map((i) => (
        <img key={i} src={`/ideas/builder-${i}.png`} alt="" className="h-7 w-7 rounded-full border-2 border-card object-cover" />
      ))}
      <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-card bg-surface-hover font-mono text-[9px]">+30</span>
    </div>
    <p className="mt-2 font-mono text-sm font-medium">$0.001 <span className="text-muted">= $0.001</span></p>
  </div>
)

const TrancheArt = () => (
  <div className="rounded-xl border border-line bg-card p-3 shadow-card">
    <div className="flex h-16 items-end gap-1.5">
      {['2x', '4x', '8x', '16x', '32x'].map((t, i) => (
        <div key={t} className="flex flex-1 flex-col items-center gap-1">
          <div className={cx('w-full rounded-sm', i < 2 ? 'bg-brand-gradient' : 'bg-surface-hover')} style={{ height: `${(i + 1) * 11}px` }} />
          <span className="font-mono text-[9px] text-muted">{t}</span>
        </div>
      ))}
    </div>
  </div>
)

const ExitArt = () => (
  <div className="rounded-xl border border-line bg-card p-3 text-[11px] shadow-card">
    <div className="flex items-center gap-2">
      <Shield className="h-4 w-4 text-brand" />
      <span className="font-bold">Liquidation triggered</span>
    </div>
    <div className="mt-2 flex items-center justify-between rounded-lg bg-success/10 px-2.5 py-2 font-mono text-success">
      <span>Returned to you</span>
      <span>+$842.10</span>
    </div>
    <p className="mt-1.5 font-mono text-[10px] text-muted">pro-rata share of the treasury</p>
  </div>
)

const FEATURES: { tag: string; title: string; body: string; art: ReactNode }[] = [
  { tag: 'Research', title: 'every idea vetted before it raises', body: 'A public memo on the market, the team and the terms — read it before you commit.', art: <ResearchArt /> },
  { tag: 'Treasury', title: 'your money sits in a DAO, not a wallet', body: 'Funds go to a treasury the idea’s DAO controls. Builders draw a fixed monthly budget.', art: <TreasuryArt /> },
  { tag: 'Decision markets', title: 'spending decided by markets', body: 'Anything above budget passes only if traders price the token higher with it.', art: <MarketArt /> },
  { tag: 'Fair price', title: 'same price for everyone', body: 'No seed round, no insider allocation, no snipers. Everyone enters at the ICO price.', art: <PriceArt /> },
  { tag: 'Aligned founders', title: 'founders win only when you do', body: 'Team tokens unlock at 2x, 4x, 8x, 16x and 32x — never within 18 months.', art: <TrancheArt /> },
  { tag: 'Downside protection', title: 'if it fails, you get your share back', body: 'The treasury is liquidated and returned pro-rata. At the 3-month checkup, at most ~33% is spent.', art: <ExitArt /> },
]

export function Features() {
  return (
    <section className="mx-auto max-w-[1200px] px-5 pt-28 md:pt-40">
      <Reveal className="max-w-2xl">
        <h2 className="text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-bold tracking-tight">invest with conviction.</h2>
        <p className="mt-3 text-lg text-muted md:text-xl">the investor-first onchain platform.</p>
      </Reveal>

      <Reveal base="reveal-stagger" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <article
            key={f.tag}
            className="group relative flex min-h-[340px] flex-col overflow-hidden rounded-2xl border border-line bg-surface p-6 transition duration-300 hover:-translate-y-1 hover:border-brand/40"
          >
            <Eyebrow>{f.tag}</Eyebrow>
            <h3 className="mt-3 text-[26px] leading-[1.1] font-bold tracking-tight">{f.title}</h3>
            <p className="mt-3 text-sm text-muted">{f.body}</p>
            <div className="mt-auto pt-6 transition duration-500 group-hover:-translate-y-1">{f.art}</div>
          </article>
        ))}
      </Reveal>
    </section>
  )
}

/* ---------- Spark vs. degen trading apps ---------- */

const ROWS = [
  ['What you buy', 'Memecoins and narratives', 'BTC, SOL and ownership coins with a treasury behind them'],
  ['Entry price', 'Snipers, bundles, insiders first', 'One ICO price for every wallet'],
  ['The team', 'Allocation unlocked on day one', 'Earns only at 2x → 32x, after 18 months'],
  ['Spending', 'Whatever the dev decides', 'Approved by decision markets'],
  ['If it fails', 'Goes to zero', 'Treasury returned to holders'],
  ['Signal', 'PnL leaderboards and hype', 'Research memos and market prices'],
]

export function Contrast() {
  return (
    <section className="mx-auto max-w-[1000px] px-5 pt-28 md:pt-40">
      <Reveal className="text-center">
        <Eyebrow>Spark vs. trading apps</Eyebrow>
        <h2 className="mt-3 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-bold tracking-tight">
          not another casino.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-muted md:text-lg">
          Trading apps are built for the next pump. Spark is built for the people who want to own what gets built.
        </p>
      </Reveal>

      <Reveal className="mt-12 grid grid-cols-[1fr] overflow-hidden rounded-2xl border border-line md:grid-cols-[180px_1fr_1fr]">
        <div className="hidden border-b border-line bg-surface p-5 md:block" />
        <div className="flex items-center gap-2 border-b border-line bg-surface p-5 text-muted">
          <Scale className="h-4 w-4" />
          <span className="font-bold">Degen apps</span>
        </div>
        <div className="gradient-border flex items-center gap-2 border-b border-line bg-brand/[0.06] p-5">
          <img src="/LOGO.svg" alt="" className="h-5 w-5" />
          <span className="font-bold">Spark</span>
        </div>
        {ROWS.map(([label, them, us]) => (
          <div key={label} className="contents">
            <div className="border-b border-line px-5 pt-4 font-mono text-[11px] tracking-wider text-muted uppercase md:py-5">{label}</div>
            <div className="flex items-start gap-2.5 border-b border-line px-5 py-3 text-muted md:py-5">
              <Cross className="mt-0.5 h-4 w-4 shrink-0 text-error/80" />
              <span className="line-through decoration-muted/40">{them}</span>
            </div>
            <div className="flex items-start gap-2.5 border-b border-line bg-brand/[0.04] px-5 py-3 font-medium md:py-5">
              <Sparkle className="mt-1 h-3.5 w-3.5 shrink-0 text-brand" />
              <span>{us}</span>
            </div>
          </div>
        ))}
      </Reveal>
    </section>
  )
}
