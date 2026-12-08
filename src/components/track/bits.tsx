import { useMemo, useState, type ReactNode } from 'react'
import { cx } from '../ui'
import { Link } from 'react-router-dom'
import { NA, ago, type Alert, type Fact, type Line } from '../../lib/track'

export function ProjectIcon({ p, size = 'h-9 w-9' }: { p: { image: string | null; name: string; ticker?: string | null }; size?: string }) {
  const [broken, setBroken] = useState(false)
  if (p.image && !broken) return <img src={p.image} alt="" onError={() => setBroken(true)} className={cx(size, 'shrink-0 rounded-xl bg-art object-cover')} />
  return (
    <span className={cx(size, 'grid shrink-0 place-items-center rounded-xl bg-brand/15 font-mono text-[11px] font-bold text-brand')}>{(p.ticker ?? p.name).slice(0, 4).toUpperCase()}</span>
  )
}

/** A value that may be missing: says so instead of printing 0 */
export function V({ v, className }: { v: string | null | undefined; className?: string }) {
  if (v == null) return <span className="text-[13px] font-normal text-muted italic">{NA}</span>
  return <span className={className}>{v}</span>
}

export function Delta({ v, suffix = '%', className }: { v: number | null | undefined; suffix?: string; className?: string }) {
  if (v == null) return <span className={cx('text-muted', className)}>—</span>
  return (
    <span className={cx('font-mono tabular-nums', v > 0 ? 'text-success' : v < 0 ? 'text-error' : 'text-muted', className)}>
      {v > 0 ? '+' : ''}
      {v.toFixed(1)}
      {suffix}
    </span>
  )
}

/** Price vs NAV per token: discount (below NAV) is the protective case */
export function PremiumBadge({ v }: { v: number | null | undefined }) {
  if (v == null) return <span className="text-[13px] text-muted italic">{NA}</span>
  const below = v < 0
  return (
    <span
      title="Gap between the price and NAV per token (treasury excluding the token ÷ adjusted supply)"
      className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[12px] tabular-nums', below ? 'bg-success/12 text-success' : v < 50 ? 'bg-surface-hover text-ink' : 'bg-brand/12 text-brand')}
    >
      {v > 0 ? '+' : ''}
      {v.toFixed(0)}%{below ? ' below NAV' : ''}
    </span>
  )
}

export function Stat({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-[10.5px] tracking-wider text-muted uppercase">{label}</p>
      <div className="mt-1 text-[17px] leading-tight font-bold tabular-nums">{children}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  )
}

export function Card({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-card shadow-card p-5 shadow-card', className)}>
      {(title || aside) && (
        <div className="mb-4 flex items-baseline justify-between gap-3">
          {title && <h3 className="text-[15px] font-bold">{title}</h3>}
          {aside && <div className="text-xs text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />
      ))}
    </div>
  )
}

export function ErrorNote({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="rounded-xl border border-error/30 bg-error/8 px-4 py-3 text-sm">
      Could not load the data ({error}).{' '}
      {retry && (
        <button onClick={retry} className="font-bold text-brand">
          Retry
        </button>
      )}
    </div>
  )
}

/**
 * A sentence with its numbered sources. Clicking a number opens what the
 * sentence relies on: the tweet, the message, the transaction or the 01Resolved figure.
 */
export function Sourced({ line, facts, className }: { line: Line; facts: Fact[]; className?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const byId = useMemo(() => new Map(facts.map((f) => [f.id, f])), [facts])
  const refs = line.sources.map((s) => byId.get(s)).filter(Boolean) as Fact[]
  const shown = open ? byId.get(open) : null
  return (
    <div className={className}>
      <span>{line.text}</span>
      {refs.map((f, i) => (
        <button
          key={f.id}
          onClick={() => setOpen(open === f.id ? null : f.id)}
          aria-expanded={open === f.id}
          title={f.source}
          className={cx(
            'ml-1 inline-grid h-[18px] min-w-[18px] -translate-y-px place-items-center rounded-md px-1 align-middle font-mono text-[10px] font-medium transition',
            open === f.id ? 'bg-brand-gradient text-white' : 'bg-surface-hover text-muted hover:text-ink',
          )}
        >
          {i + 1}
        </button>
      ))}
      {shown && <FactCard f={shown} />}
    </div>
  )
}

export function FactCard({ f }: { f: Fact }) {
  return (
    <div className="mt-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-2 font-mono text-[10.5px] tracking-wide text-muted uppercase">
        <span>{f.source}</span>
        {f.ts && <span>· {ago(f.ts)}</span>}
      </div>
      <p className="mt-1 leading-relaxed text-ink/90">{f.text}</p>
      {f.url && (
        <a href={f.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-brand">
          Open source ↗
        </a>
      )}
    </div>
  )
}

/** Small line chart, no dependencies. Series share the y axis. */
export function LineChart({
  series,
  height = 200,
  format = (v: number) => v.toFixed(2),
}: {
  series: { name: string; color: string; points: [number, number][]; dashed?: boolean }[]
  height?: number
  format?: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const all = series.flatMap((s) => s.points)
  if (all.length < 2) return <Empty>Not enough history yet to draw the chart.</Empty>
  const W = 640
  const H = height
  const pad = { l: 8, r: 64, t: 10, b: 22 }
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  let y0 = Math.min(...ys)
  let y1 = Math.max(...ys)
  const span = y1 - y0 || y1 * 0.1 || 1
  y0 -= span * 0.08
  y1 += span * 0.08
  const X = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r)
  const Y = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b)
  const ticks = [0, 0.5, 1].map((k) => y0 + (y1 - y0) * k)
  const base = series[0].points
  const hx = hover != null ? base[hover] : null
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none"
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
          const x = x0 + (((e.clientX - r.left) / r.width) * W - pad.l) / (W - pad.l - pad.r) * (x1 - x0)
          let best = 0
          for (let i = 1; i < base.length; i++) if (Math.abs(base[i][0] - x) < Math.abs(base[best][0] - x)) best = i
          setHover(best)
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={series.map((s) => s.name).join(' et ')}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke="var(--line)" />
            <text x={W - pad.r + 6} y={Y(t) + 3.5} fontSize="10" fill="var(--muted)" fontFamily="Geist Mono, monospace">
              {format(t)}
            </text>
          </g>
        ))}
        {[x0, x1].map((t, i) => (
          <text key={t} x={i ? W - pad.r : pad.l} y={H - 6} fontSize="10" textAnchor={i ? 'end' : 'start'} fill="var(--muted)" fontFamily="Geist Mono, monospace">
            {new Date(t).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
          </text>
        ))}
        {series.map((s) => (
          <path
            key={s.name}
            d={s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? 1.5 : 2}
            strokeDasharray={s.dashed ? '4 4' : undefined}
            strokeLinejoin="round"
          />
        ))}
        {hx && <line x1={X(hx[0])} x2={X(hx[0])} y1={pad.t} y2={H - pad.b} stroke="var(--muted)" strokeDasharray="2 3" />}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {series.map((s) => {
          const pt = hover != null ? s.points.reduce((b, p) => (hx && Math.abs(p[0] - hx[0]) < Math.abs(b[0] - hx[0]) ? p : b), s.points[s.points.length - 1]) : s.points[s.points.length - 1]
          return (
            <span key={s.name} className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 rounded" style={{ background: s.color }} />
              <span className="text-muted">{s.name}</span>
              <span className="font-mono tabular-nums">{format(pt[1])}</span>
            </span>
          )
        })}
        {hx && <span className="font-mono text-muted">{new Date(hx[0]).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
      </div>
    </div>
  )
}

export function AlertRow({ a }: { a: Alert }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-surface px-3.5 py-3">
      <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.severity === 'critical' ? 'bg-error' : 'bg-brand')} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Link to={`/app/p/${a.slug}`} className="text-sm font-bold hover:underline">
            {a.title}
          </Link>
          <span className="font-mono text-[11px] text-muted">{ago(a.ts)}</span>
        </div>
        {a.body && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{a.body}</p>}
        {a.url && (
          <a href={a.url} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand">
            Source ↗
          </a>
        )}
      </div>
    </li>
  )
}
