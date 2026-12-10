import { useEffect, useMemo, useRef, useState } from 'react'
import { ColorType, CrosshairMode, LineType, createChart, type IChartApi, type ISeriesApi, type Time } from 'lightweight-charts'
import { cx } from '../ui'
import { fmtPct, fmtPrice } from '../../lib/track'

/** [day, open, high, low, close, volume]: open/high/low are null for days known only by their close */
export type PriceRow = [string, number | null, number | null, number | null, number, number | null]
type Bar = { time: string; end: string; open: number; high: number; low: number; close: number; volume: number; nav: number | null }

type Kind = 'candles' | 'line'
type Step = 'D' | 'W' | 'M'
type Range = '3M' | 'ALL'

const UP = '#00b078'
const DOWN = '#d64853'
const BRAND = '#f59122'

/** Monday of the ISO week, or the first day of the month: the date a weekly or monthly bar is drawn at */
function bucket(day: string, step: Step) {
  if (step === 'D') return day
  if (step === 'M') return `${day.slice(0, 7)}-01`
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

function build(prices: PriceRow[], nav: [string, number][], step: Step, range: Range): Bar[] {
  const from = range === '3M' ? new Date(Date.now() - 92 * 86400000).toISOString().slice(0, 10) : ''
  const bars: Bar[] = []
  let prev: number | null = null
  let n = 0
  let lastNav: number | null = null
  for (const [day, o, h, l, c, v] of prices) {
    // A day known only by its close opens at the previous close
    const open = o ?? prev ?? c
    const high = h ?? Math.max(open, c)
    const low = l ?? Math.min(open, c)
    prev = c
    while (n < nav.length && nav[n][0] <= day) lastNav = nav[n++][1]
    if (day < from) continue
    const t = bucket(day, step)
    const cur = bars[bars.length - 1]
    if (cur && cur.time === t) {
      cur.high = Math.max(cur.high, high)
      cur.low = Math.min(cur.low, low)
      cur.close = c
      cur.volume += v ?? 0
      cur.end = day
      cur.nav = lastNav
    } else bars.push({ time: t, end: day, open, high, low, close: c, volume: v ?? 0, nav: lastNav })
  }
  return bars
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** Price from CoinGecko, NAV per token from 01Resolved drawn over it: the gap between the two is the premium */
export function PriceNavChart({ prices, nav, ticker }: { prices: PriceRow[]; nav: [string, number][]; ticker: string | null }) {
  const [kind, setKind] = useState<Kind>('candles')
  const [step, setStep] = useState<Step>('D')
  const [range, setRange] = useState<Range>('3M')
  const [hover, setHover] = useState<Bar | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme)

  const bars = useMemo(() => build(prices, nav, step, range), [prices, nav, step, range])
  const firstCandle = prices.find((r) => r[1] != null)?.[0] ?? null
  const shown = hover ?? bars[bars.length - 1] ?? null
  const ref = bars[bars.length - 1]?.close ?? 1
  const precision = ref < 0.001 ? 7 : ref < 0.01 ? 6 : ref < 1 ? 4 : 2

  // The page switches theme by attribute: follow it
  useEffect(() => {
    const o = new MutationObserver(() => setTheme(document.documentElement.dataset.theme))
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => o.disconnect()
  }, [])

  useEffect(() => {
    if (!box.current) return
    const ink = css('--muted') || '#828282'
    const line = css('--line') || 'rgba(127,127,127,.15)'
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: ink, fontFamily: 'Geist Mono, ui-monospace, monospace', fontSize: 11 },
      grid: { vertLines: { visible: false }, horzLines: { color: line } },
      // Price and NAV keep the top 78%; the volume bars sit below them
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.24 } },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
      crosshair: { mode: CrosshairMode.Magnet },
      // The margin kept for the volume can reach below zero: no label there
      localization: { priceFormatter: (v: number) => (v < 0 ? '' : (fmtPrice(v) ?? '')) },
    })
    chart.current = c
    const format = { type: 'price' as const, precision, minMove: 1 / 10 ** precision }

    let main: ISeriesApi<'Candlestick'> | ISeriesApi<'Area'>
    if (kind === 'candles') {
      const s = c.addCandlestickSeries({ upColor: UP, downColor: DOWN, wickUpColor: UP, wickDownColor: DOWN, borderVisible: false, priceFormat: format })
      s.setData(bars.map((b) => ({ time: b.time as Time, open: b.open, high: b.high, low: b.low, close: b.close })))
      main = s
    } else {
      const s = c.addAreaSeries({ lineColor: BRAND, topColor: 'rgba(245,145,34,.22)', bottomColor: 'rgba(245,145,34,0)', lineWidth: 2, priceFormat: format })
      s.setData(bars.map((b) => ({ time: b.time as Time, value: b.close })))
      main = s
    }
    const vol = c.addHistogramSeries({ priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false })
    c.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
    vol.setData(bars.map((b) => ({ time: b.time as Time, value: b.volume, color: b.close >= b.open ? 'rgba(0,176,120,.3)' : 'rgba(214,72,83,.3)' })))
    const navLine = c.addLineSeries({ color: UP, lineWidth: 2, lineStyle: 2, lineType: LineType.WithSteps, priceFormat: format, title: 'NAV', crosshairMarkerVisible: false })
    navLine.setData(bars.filter((b) => b.nav != null).map((b) => ({ time: b.time as Time, value: b.nav! })))
    c.timeScale().fitContent()

    const byTime = new Map(bars.map((b) => [b.time, b]))
    c.subscribeCrosshairMove((e) => setHover(e.time != null && e.seriesData.get(main) ? (byTime.get(String(e.time)) ?? null) : null))
    return () => {
      c.remove()
      chart.current = null
    }
  }, [bars, kind, precision, theme])

  const premium = shown?.nav ? (shown.close / shown.nav - 1) * 100 : null
  const label = shown
    ? step === 'D'
      ? new Date(`${shown.time}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
      : step === 'W'
        ? `Week of ${new Date(`${shown.time}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
        : new Date(`${shown.time}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    : null

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Seg value={kind} onChange={setKind} options={[['candles', 'Candles'], ['line', 'Line']]} label="Chart type" />
        <Seg value={step} onChange={setStep} options={[['D', 'Daily'], ['W', 'Weekly'], ['M', 'Monthly']]} label="Interval" />
        <Seg value={range} onChange={setRange} options={[['3M', '3M'], ['ALL', 'All']]} label="Time frame" />
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[12.5px] text-muted tabular-nums" aria-live="polite">
        {label && <span>{label}</span>}
        <span>
          {ticker ? `$${ticker}` : 'Price'} <span className="text-ink">{fmtPrice(shown?.close) ?? '—'}</span>
        </span>
        <span>
          NAV <span className="text-ink">{fmtPrice(shown?.nav) ?? '—'}</span>
        </span>
        <span>
          Premium <span className={premium == null ? '' : premium >= 0 ? 'text-brand' : 'text-success'}>{fmtPct(premium) ?? '—'}</span>
        </span>
      </div>

      <div ref={box} className="mt-2 h-[340px] md:h-[400px]" />

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded" style={{ background: kind === 'line' ? BRAND : UP }} />
          Price · CoinGecko
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-3 border-t-2 border-dashed" style={{ borderColor: UP }} />
          NAV per token · 01Resolved
        </span>
      </div>
      <p className="mt-2 text-xs text-muted">
        Above the green line, the token trades for more than its share of the treasury; below it, the treasury is worth more than the price.
        {firstCandle && prices[0][0] < firstCandle && ` Before ${new Date(`${firstCandle}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}, CoinGecko only gives the daily close: those candles have no wicks.`}
      </p>
    </div>
  )
}

function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl bg-surface p-0.5">
      {options.map(([v, t]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={cx('h-8 rounded-[10px] px-3 text-[13px] font-bold transition', value === v ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}
        >
          {t}
        </button>
      ))}
    </div>
  )
}
