import { useEffect, useMemo, useRef, useState } from 'react'
import type { Candle, Range } from '../../lib/market'
import { fmtPrice, fmtUsd } from '../../lib/market'

export type Overlay = { value: number; label: string; color: string }

const H = 430
const PAD_R = 84
const PAD_T = 36
const VOL_H = 64
const AXIS_B = 26

function niceTicks(min: number, max: number, count = 5) {
  const span = max - min
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v)
  return out
}

function timeLabel(t: number, range: Range) {
  const d = new Date(t)
  if (range === '1D') return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function PriceChart({
  candles,
  range,
  type,
  overlays,
  multiplier = 1,
  name,
}: {
  candles: Candle[]
  range: Range
  type: 'candles' | 'line'
  overlays: Overlay[]
  multiplier?: number
  name: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(800)
  const [hover, setHover] = useState<{ i: number; y: number } | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fmt = (v: number) => (multiplier === 1 ? fmtPrice(v) : fmtUsd(v * multiplier, 2))

  const g = useMemo(() => {
    const n = candles.length
    const plotW = W - PAD_R
    const plotH = H - PAD_T - VOL_H - AXIS_B
    let lo = Math.min(...candles.map((c) => c.l))
    let hi = Math.max(...candles.map((c) => c.h))
    const pad = (hi - lo) * 0.08 || hi * 0.05
    lo -= pad
    hi += pad
    const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo)) * plotH
    const cw = plotW / Math.max(n, 1)
    const maxV = Math.max(...candles.map((c) => c.v), 1)
    const ticks = niceTicks(lo, hi)
    const timeIdx = Array.from({ length: 6 }, (_, k) => Math.round(((k + 0.5) / 6) * (n - 1)))
    const line = candles.map((c, i) => `${i ? 'L' : 'M'}${(i * cw + cw / 2).toFixed(1)},${y(c.c).toFixed(1)}`).join(' ')
    return { n, plotW, plotH, lo, hi, y, cw, maxV, ticks, timeIdx, line }
  }, [candles, W])

  if (!candles.length) return <div className="grid h-[430px] place-items-center text-muted">No trading history yet.</div>

  const last = candles[candles.length - 1]
  const first = candles[0]
  const shown = hover ? candles[hover.i] : last
  const chg = ((shown.c - (hover ? shown.o : first.o)) / (hover ? shown.o : first.o)) * 100
  const up = last.c >= first.o
  const priceAtY = (py: number) => g.lo + (1 - (py - PAD_T) / g.plotH) * (g.hi - g.lo)

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left
    const yy = e.clientY - r.top
    if (x > g.plotW) return setHover(null)
    setHover({ i: Math.min(g.n - 1, Math.max(0, Math.floor(x / g.cw))), y: yy })
  }

  return (
    <div ref={box} className="relative w-full select-none">
      {/* Legend */}
      <div className="pointer-events-none absolute top-2 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px]">
        <span className="font-sans text-sm font-bold">{name}</span>
        {(['o', 'h', 'l', 'c'] as const).map((k) => (
          <span key={k} className="text-muted">
            {k.toUpperCase()} <span className={shown.c >= shown.o ? 'text-success' : 'text-error'}>{fmt(shown[k])}</span>
          </span>
        ))}
        <span className={chg >= 0 ? 'text-success' : 'text-error'}>
          {chg >= 0 ? '+' : ''}
          {chg.toFixed(2)}%
        </span>
      </div>

      <svg width={W} height={H} className="block" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="pc-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={up ? '#00b078' : '#d64853'} stopOpacity="0.22" />
            <stop offset="1" stopColor={up ? '#00b078' : '#d64853'} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Grid and price axis */}
        {g.ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={g.plotW} y1={g.y(v)} y2={g.y(v)} stroke="var(--line)" />
            <text x={W - 8} y={g.y(v) + 4} textAnchor="end" className="fill-muted font-mono text-[11px]">
              {fmt(v)}
            </text>
          </g>
        ))}
        {g.timeIdx.map((i) => (
          <g key={i}>
            <line x1={i * g.cw + g.cw / 2} x2={i * g.cw + g.cw / 2} y1={PAD_T - 10} y2={H - AXIS_B} stroke="var(--line)" />
            <text x={i * g.cw + g.cw / 2} y={H - 8} textAnchor="middle" className="fill-muted font-mono text-[11px]">
              {timeLabel(candles[i].t, range)}
            </text>
          </g>
        ))}

        {/* Volume */}
        {candles.map((c, i) => {
          const h = (c.v / g.maxV) * (VOL_H - 10)
          return (
            <rect
              key={`v${i}`}
              x={i * g.cw + g.cw * 0.18}
              width={Math.max(1, g.cw * 0.64)}
              y={H - AXIS_B - h}
              height={h}
              fill={c.c >= c.o ? '#00b078' : '#d64853'}
              opacity={0.3}
            />
          )
        })}

        {/* Price */}
        {type === 'line' ? (
          <>
            <path d={`${g.line} L${(g.n - 0.5) * g.cw},${PAD_T + g.plotH} L${g.cw / 2},${PAD_T + g.plotH} Z`} fill="url(#pc-area)" />
            <path d={g.line} fill="none" stroke={up ? '#00b078' : '#d64853'} strokeWidth="1.8" strokeLinejoin="round" />
          </>
        ) : (
          candles.map((c, i) => {
            const x = i * g.cw + g.cw / 2
            const color = c.c >= c.o ? '#00b078' : '#d64853'
            const top = g.y(Math.max(c.o, c.c))
            const bottom = g.y(Math.min(c.o, c.c))
            return (
              <g key={`c${i}`}>
                <line x1={x} x2={x} y1={g.y(c.h)} y2={g.y(c.l)} stroke={color} strokeWidth={1} />
                <rect x={x - Math.max(1, g.cw * 0.31)} width={Math.max(1, g.cw * 0.62)} y={top} height={Math.max(1, bottom - top)} fill={color} />
              </g>
            )
          })
        )}

        {/* Overlays: ICO price, treasury floor. Off-scale values pin to the edge. */}
        {overlays.map((o) => {
          const off = o.value < g.lo ? 'below' : o.value > g.hi ? 'above' : null
          const yy = off === 'below' ? PAD_T + g.plotH - 4 : off === 'above' ? PAD_T + 4 : g.y(o.value)
          return (
            <g key={o.label}>
              {!off && <line x1={0} x2={g.plotW} y1={yy} y2={yy} stroke={o.color} strokeDasharray="5 5" strokeWidth={1.2} />}
              <rect x={g.plotW - 4 - o.label.length * 6.6 - (off ? 14 : 0)} y={yy - 9} width={o.label.length * 6.6 + 10 + (off ? 14 : 0)} height={18} rx={4} fill={o.color} />
              <text x={g.plotW - 9} y={yy + 4} textAnchor="end" className="fill-white font-mono text-[10.5px] font-medium">
                {off === 'below' ? '↓ ' : off === 'above' ? '↑ ' : ''}
                {o.label}
              </text>
            </g>
          )
        })}

        {/* Last price */}
        <line x1={0} x2={g.plotW} y1={g.y(last.c)} y2={g.y(last.c)} stroke={up ? '#00b078' : '#d64853'} strokeDasharray="1 3" />
        <rect x={g.plotW + 2} y={g.y(last.c) - 10} width={PAD_R - 4} height={20} rx={4} fill={up ? '#00b078' : '#d64853'} />
        <text x={W - 8} y={g.y(last.c) + 4} textAnchor="end" className="fill-white font-mono text-[11px] font-medium">
          {fmt(last.c)}
        </text>

        {/* Crosshair */}
        {hover && (
          <g pointerEvents="none">
            <line x1={hover.i * g.cw + g.cw / 2} x2={hover.i * g.cw + g.cw / 2} y1={PAD_T - 10} y2={H - AXIS_B} stroke="var(--muted)" strokeDasharray="3 3" />
            {hover.y > PAD_T && hover.y < PAD_T + g.plotH && (
              <>
                <line x1={0} x2={g.plotW} y1={hover.y} y2={hover.y} stroke="var(--muted)" strokeDasharray="3 3" />
                <rect x={g.plotW + 2} y={hover.y - 10} width={PAD_R - 4} height={20} rx={4} fill="var(--ink)" />
                <text x={W - 8} y={hover.y + 4} textAnchor="end" className="fill-bg font-mono text-[11px]">
                  {fmt(priceAtY(hover.y))}
                </text>
              </>
            )}
            <rect x={Math.min(Math.max(0, hover.i * g.cw + g.cw / 2 - 50), g.plotW - 100)} y={H - AXIS_B + 2} width={100} height={20} rx={4} fill="var(--ink)" />
            <text x={Math.min(Math.max(50, hover.i * g.cw + g.cw / 2), g.plotW - 50)} y={H - 8} textAnchor="middle" className="fill-bg font-mono text-[11px]">
              {new Date(candles[hover.i].t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}
