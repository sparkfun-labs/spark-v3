import { Eyebrow, Reveal, cx } from './ui'

/* Demo portfolio shown in the product mockups. */
const HOLDINGS = [
  { ticker: 'ACCRUE', img: '/ideas/idea-accrue.svg', value: 3120.4, change: 52.1, backing: 0.94 },
  { ticker: 'PREDICT', img: '/ideas/idea-predict-v2.jpg', value: 2480.12, change: 70.0, backing: 0.81 },
  { ticker: 'KREW', img: '/ideas/idea-mimikrew.jpg', value: 2210.0, change: 10.5, backing: 1.02 },
  { ticker: 'DRAWUP', img: '/ideas/idea-drawup.jpg', value: 1940.55, change: 18.3, backing: 0.88 },
  { ticker: 'LFOWN', img: '/ideas/idea-lfown.png', value: 1690.8, change: -6.2, backing: 0.97 },
  { ticker: 'BASKET', img: '/ideas/idea-basket-2.png', value: 1038.45, change: 3.9, backing: 0.99 },
]

const SERIES = [40, 42, 41, 45, 44, 48, 47, 52, 50, 55, 58, 56, 61, 60, 64, 63, 68, 72, 70, 75, 74, 79, 83, 81, 86, 90, 88, 94]

function chartPath(w: number, h: number, pad = 6) {
  const min = Math.min(...SERIES)
  const max = Math.max(...SERIES)
  const pts = SERIES.map((v, i) => [(i / (SERIES.length - 1)) * w, h - pad - ((v - min) / (max - min)) * (h - pad * 2)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  return { line, area: `${line} L${w},${h} L0,${h} Z` }
}

const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Change({ v, className }: { v: number; className?: string }) {
  return (
    <span className={cx('font-mono tabular-nums', v >= 0 ? 'text-success' : 'text-error', className)}>
      {v >= 0 ? '+' : ''}
      {v.toFixed(1)}%
    </span>
  )
}

function Desktop() {
  const { line, area } = chartPath(560, 180)
  return (
    <div className="grid grid-cols-1 text-left text-[12px] sm:grid-cols-[180px_1fr] lg:grid-cols-[200px_1fr_220px]">
      {/* Sidebar: holdings */}
      <aside className="hidden border-r border-line p-3 sm:block">
        <img src="/spark-logo.png" alt="" className="mb-4 h-4 w-auto opacity-90" />
        <p className="mb-2 font-mono text-[10px] tracking-wider text-muted uppercase">Holdings</p>
        <ul className="flex flex-col gap-0.5">
          {HOLDINGS.map((h, i) => (
            <li key={h.ticker} className={cx('flex items-center gap-2 rounded-lg px-2 py-1.5', i === 0 && 'bg-surface-hover')}>
              <img src={h.img} alt="" className="h-6 w-6 rounded-md bg-art object-cover" />
              <span className="font-bold">{h.ticker}</span>
              <Change v={h.change} className="ml-auto text-[10px]" />
            </li>
          ))}
        </ul>
      </aside>

      {/* Main: portfolio */}
      <div className="min-w-0 p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-mono text-[10px] tracking-wider text-muted uppercase">Portfolio value</p>
            <p className="mt-1 text-[28px] leading-none font-bold tabular-nums">$12,480.32</p>
            <p className="mt-1.5">
              <Change v={24.6} /> <span className="text-muted">since first investment</span>
            </p>
          </div>
          <div className="flex gap-1 rounded-lg border border-line p-0.5 font-mono text-[10px]">
            {['1W', '1M', '3M', 'ALL'].map((r) => (
              <span key={r} className={cx('rounded-md px-2 py-1', r === '3M' ? 'bg-ink text-bg' : 'text-muted')}>
                {r}
              </span>
            ))}
          </div>
        </div>
        <svg viewBox="0 0 560 180" className="mt-3 h-[150px] w-full" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#f59122" stopOpacity="0.35" />
              <stop offset="1" stopColor="#f59122" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="stroke" x1="0" x2="1">
              <stop offset="0" stopColor="#f59122" />
              <stop offset="1" stopColor="#f85e1b" />
            </linearGradient>
          </defs>
          {[45, 90, 135].map((y) => (
            <line key={y} x1="0" x2="560" y1={y} y2={y} stroke="var(--line)" strokeDasharray="3 5" />
          ))}
          <path d={area} fill="url(#area)" />
          <path d={line} className="draw" fill="none" stroke="url(#stroke)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>

        <table className="mt-3 w-full">
          <thead className="font-mono text-[10px] tracking-wider text-muted uppercase">
            <tr className="border-b border-line">
              <th className="py-2 text-left font-medium">Asset</th>
              <th className="py-2 text-right font-medium">Value</th>
              <th className="py-2 text-right font-medium">Return</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Treasury backing</th>
            </tr>
          </thead>
          <tbody>
            {HOLDINGS.slice(0, 4).map((h) => (
              <tr key={h.ticker} className="border-b border-line last:border-0">
                <td className="py-2 font-bold">{h.ticker}</td>
                <td className="py-2 text-right font-mono tabular-nums">${fmt(h.value)}</td>
                <td className="py-2 text-right">
                  <Change v={h.change} />
                </td>
                <td className="hidden py-2 sm:table-cell">
                  <div className="ml-auto flex w-[120px] items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-hover">
                      <div className="bg-brand-gradient h-full" style={{ width: `${Math.min(h.backing, 1) * 100}%` }} />
                    </div>
                    <span className="font-mono text-[10px] text-muted">{h.backing.toFixed(2)}x</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Right rail: governance */}
      <aside className="hidden border-l border-line p-3 lg:block">
        <p className="mb-2 font-mono text-[10px] tracking-wider text-muted uppercase">Open decisions</p>
        {[
          { t: 'ACCRUE-004 · Hire a second engineer', pass: 71 },
          { t: 'PREDICT-007 · Deploy on Base', pass: 44 },
          { t: 'KREW-002 · Buy back 2% of supply', pass: 63 },
        ].map((d) => (
          <div key={d.t} className="mb-2 rounded-xl border border-line bg-surface p-2.5">
            <p className="leading-snug font-bold">{d.t}</p>
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full">
              <div className="bg-success" style={{ width: `${d.pass}%` }} />
              <div className="flex-1 bg-error/70" />
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[10px]">
              <span className="text-success">Pass {d.pass}%</span>
              <span className="text-muted">ends 2d</span>
            </div>
          </div>
        ))}
        <div className="mt-3 rounded-xl bg-brand/10 p-2.5">
          <p className="font-mono text-[10px] tracking-wider text-brand uppercase">Research memo</p>
          <p className="mt-1 leading-snug font-bold">COPE · Synthetic perps</p>
          <p className="mt-0.5 text-muted">Raise opens in 3 days</p>
        </div>
      </aside>
    </div>
  )
}

function Phone() {
  return (
    <div className="w-[230px] rounded-[38px] border border-line bg-card p-2 shadow-[0_40px_80px_-20px_rgb(0_0_0/0.6)] ring-1 ring-black/40">
      <div className="relative overflow-hidden rounded-[30px] border border-line bg-bg px-3.5 pt-8 pb-4 text-left text-[11px]">
        <div className="absolute top-2 left-1/2 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
        <p className="font-mono text-[9px] tracking-wider text-muted uppercase">My portfolio</p>
        <p className="mt-1 text-[22px] leading-none font-bold tabular-nums">$12,480</p>
        <p className="mt-1">
          <Change v={24.6} />
        </p>
        <div className="mt-3 flex h-2 overflow-hidden rounded-full">
          {['#f59122', '#f85e1b', '#ffb867', '#c2410c', '#fcd9a8', '#7c2d12'].map((c, i) => (
            <div key={c} style={{ background: c, flex: HOLDINGS[i].value }} />
          ))}
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {HOLDINGS.slice(0, 5).map((h) => (
            <li key={h.ticker} className="flex items-center gap-2">
              <img src={h.img} alt="" className="h-7 w-7 rounded-lg bg-art object-cover" />
              <div>
                <p className="font-bold">{h.ticker}</p>
                <p className="font-mono text-[9px] text-muted">backing {h.backing.toFixed(2)}x</p>
              </div>
              <div className="ml-auto text-right">
                <p className="font-mono tabular-nums">${Math.round(h.value).toLocaleString('en-US')}</p>
                <Change v={h.change} className="text-[9px]" />
              </div>
            </li>
          ))}
        </ul>
        <div className="bg-brand-gradient mt-4 rounded-xl py-2.5 text-center text-[12px] font-bold text-white">Back a new idea</div>
      </div>
    </div>
  )
}

export function Devices() {
  return (
    <section className="relative mx-auto max-w-[1200px] px-5 pt-28 md:pt-40">
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>Now on web & mobile</Eyebrow>
        <h2 className="mt-3 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-bold tracking-tight">
          invest from anywhere.
          <br />
          <span className="text-muted">stay in control.</span>
        </h2>
        <p className="mt-5 text-muted md:text-lg">
          Track your positions, the treasury behind every coin and each decision being voted on — on your desktop or in your pocket.
        </p>
      </Reveal>

      <Reveal base="tilt-in" className="relative mx-auto mt-14 max-w-[1140px] pb-28">
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_50px_120px_-40px_rgb(245_145_34/0.35)] md:mr-[150px] lg:mr-[190px]">
          <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-ink/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-ink/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-ink/15" />
            <span className="mx-auto rounded-md bg-surface px-10 py-0.5 font-mono text-[10px] text-muted">app.justspark.fun</span>
          </div>
          <Desktop />
        </div>
        <div className="absolute right-0 bottom-0 hidden md:block">
          <Phone />
        </div>
      </Reveal>
    </section>
  )
}
