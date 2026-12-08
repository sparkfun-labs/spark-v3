import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { cx } from '../../components/ui'
import { ErrorNote } from '../../components/track/bits'
import { CoinIcon } from '../../components/track/news'
import { api, fmtPct, fmtPrice, shortAddr, useApi, useUser, type Position, type ProjectRow } from '../../lib/track'

type Draft = { amount: string; entry: string }
const num = (s: string) => {
  const v = Number(s.replace(/[\s,]/g, ''))
  return s.trim() && Number.isFinite(v) && v >= 0 ? v : null
}
const isAddr = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim())

/** Fake holdings for the demo: no real holder's wallet is ever shown */
const DEMO = [
  { amount: 12400, entryVs: 0.72 },
  { amount: 1850, entryVs: 1.27 },
  { amount: 52000, entryVs: 0.88 },
  { amount: 21000, entryVs: 1.08 },
]

export default function Setup() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const linked = params.get('wallet')
  const { user, update } = useUser()
  const { data, error, reload } = useApi<ProjectRow[]>('/api/projects')
  const coins = useMemo(() => (data ?? []).filter((p) => p.kind === 'ownership' && p.status === 'active'), [data])

  const [picked, setPicked] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      user.follows.map((s) => {
        const p = user.positions?.[s]
        return [
          s,
          {
            amount: p?.amount != null ? String(p.amount) : '',
            entry: p?.entry != null ? String(p.entry) : '',
          },
        ]
      }),
    ),
  )
  const [wallet, setWallet] = useState(linked ?? (user.demo ? '' : (user.wallet ?? '')))
  const [source, setSource] = useState<{
    wallet: string | null
    demo: boolean
  }>({ wallet: user.demo ? null : user.wallet, demo: !!user.demo })
  const [detect, setDetect] = useState<{
    busy?: boolean
    error?: string
    found?: number
  }>({})
  const [q, setQ] = useState('')

  // Entry defaults to today's price once prices are known
  useEffect(() => {
    if (!coins.length) return
    setPicked((cur) => {
      let changed = false
      const next = { ...cur }
      for (const [s, d] of Object.entries(cur)) {
        const price = coins.find((c) => c.slug === s)?.metrics?.price
        if (!d.entry && price != null && !user.positions?.[s]) {
          next[s] = { ...d, entry: String(+price.toPrecision(4)) }
          changed = true
        }
      }
      return changed ? next : cur
    })
  }, [coins, user.positions])

  const priceOf = (s: string) => coins.find((c) => c.slug === s)?.metrics?.price ?? null
  const draftFor = (s: string, amount = ''): Draft => {
    const pr = priceOf(s)
    return { amount, entry: pr != null ? String(+pr.toPrecision(4)) : '' }
  }

  const toggle = (s: string) =>
    setPicked((cur) => {
      const next = { ...cur }
      if (next[s]) delete next[s]
      else next[s] = draftFor(s)
      return next
    })

  /** fresh: the selection becomes exactly this wallet's coins (used by wallet links) */
  const runDetect = async (addr = wallet.trim(), fresh = false) => {
    if (!isAddr(addr)) return setDetect({ error: 'This does not look like a Solana address.' })
    setDetect({ busy: true })
    try {
      const h = await api<{ slug: string; balance: number | null }[]>(`/api/wallet/${addr}`)
      const known = h.filter((x) => coins.some((c) => c.slug === x.slug))
      setPicked((cur) => {
        const next = fresh ? {} : { ...cur }
        for (const x of known)
          next[x.slug] = {
            ...(next[x.slug] ?? draftFor(x.slug)),
            amount: x.balance != null ? String(+x.balance.toFixed(2)) : '',
          }
        return next
      })
      setSource({ wallet: addr, demo: false })
      setDetect({ found: known.length })
    } catch (e) {
      setDetect({ error: (e as Error).message })
    }
  }

  // Wallet link: detect once the coin list is loaded, then drop the address from the URL
  useEffect(() => {
    if (!linked || !coins.length) return
    setParams({}, { replace: true })
    if (isAddr(linked)) void runDetect(linked, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, coins.length])

  const useDemo = () => {
    const sample = coins.filter((c) => c.tier === 'v1' && c.metrics?.price != null).slice(0, DEMO.length)
    setPicked(
      Object.fromEntries(
        sample.map((c, i) => [
          c.slug,
          {
            amount: String(DEMO[i].amount),
            entry: String(+((c.metrics!.price as number) * DEMO[i].entryVs).toPrecision(4)),
          },
        ]),
      ),
    )
    setWallet('')
    setSource({ wallet: null, demo: true })
    setDetect({ found: sample.length })
  }

  const save = () => {
    const now = new Date().toISOString()
    const positions: Record<string, Position> = {}
    for (const [s, d] of Object.entries(picked))
      positions[s] = {
        amount: num(d.amount),
        entry: num(d.entry),
        addedAt: user.positions?.[s]?.addedAt ?? now,
      }
    update({
      follows: Object.keys(picked),
      positions,
      wallet: source.wallet,
      demo: source.demo,
    })
    nav('/app')
  }

  const list = coins.filter((c) => {
    const t = q.trim().toLowerCase()
    return !t || c.name.toLowerCase().includes(t) || (c.ticker ?? '').toLowerCase().includes(t)
  })
  const count = Object.keys(picked).length
  const editing = user.follows.length > 0

  return (
    <div className="mx-auto max-w-[760px] pb-16">
      <p className="text-xs font-medium tracking-wide text-brand uppercase">{editing ? 'Edit coins' : 'Step 1 · Set up'}</p>
      <h1 className="mt-2 text-[clamp(2.5rem,6vw,4rem)] leading-none font-bold">Track your coins</h1>
      <p className="mt-3 max-w-[560px] text-[15px] leading-relaxed text-muted md:text-[17px]">
        Paste your wallet to detect the ownership coins you hold, or pick them from the list. Read-only: Spark never asks you to sign anything.
      </p>

      {/* Wallet */}
      <section className="mt-8 rounded-2xl border border-line bg-card shadow-card p-5 md:p-6">
        <label htmlFor="wallet" className="text-[15px] font-bold">
          Your Solana wallet
        </label>
        <div className="mt-3 flex flex-col gap-2.5 md:flex-row">
          <input
            id="wallet"
            value={wallet}
            onChange={(e) => setWallet(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runDetect()}
            placeholder="Paste a wallet address"
            spellCheck={false}
            autoComplete="off"
            className="h-12 w-full min-w-0 shrink-0 rounded-xl border border-line bg-surface md:flex-1 px-4 font-mono text-[14px] text-ink outline-none placeholder:font-sans placeholder:text-muted focus:border-brand"
          />
          <button
            onClick={() => runDetect()}
            disabled={detect.busy || !wallet.trim() || !coins.length}
            className="h-12 shrink-0 rounded-xl bg-ink px-5 text-[15px] font-bold text-bg transition hover:bg-ink/85 disabled:opacity-40"
          >
            {detect.busy ? 'Detecting…' : 'Detect coins'}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
          <span className={cx(detect.error ? 'text-error' : 'text-muted')}>
            {detect.error ??
              (detect.found != null
                ? source.demo
                  ? `Demo wallet: ${detect.found} coins with sample amounts.`
                  : detect.found
                    ? `Found ${detect.found} ownership coin${detect.found > 1 ? 's' : ''} in ${shortAddr(source.wallet ?? '')}.`
                    : 'No ownership coins found in this wallet. Pick them from the list below.'
                : 'Balances are read once to fill the list. Nobody else sees your wallet.')}
          </span>
          <button onClick={useDemo} disabled={!coins.length} className="font-bold text-brand hover:underline disabled:opacity-40">
            Use a demo wallet
          </button>
        </div>
      </section>

      <div className="my-7 flex items-center gap-4 text-xs font-medium text-muted">
        <span className="h-px flex-1 bg-line" />
        OR
        <span className="h-px flex-1 bg-line" />
      </div>

      {/* List */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl leading-tight font-bold">Pick from the list</h2>
            <p className="mt-1 text-[14px] text-muted">{coins.length ? `${coins.length} active ownership coins` : 'Loading coins…'}</p>
          </div>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search coins"
            className="h-10 w-full rounded-xl border border-line bg-card shadow-card px-3.5 text-[14px] text-ink outline-none placeholder:text-muted focus:border-brand md:w-56"
          />
        </div>

        {error && (
          <div className="mt-4">
            <ErrorNote error={error} retry={reload} />
          </div>
        )}

        <ul className="mt-4 overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          {!data &&
            !error &&
            Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 border-t border-line px-4 py-4 first:border-t-0">
                <div className="h-10 w-10 animate-pulse rounded-full bg-surface" />
                <div className="h-4 w-40 animate-pulse rounded bg-surface" />
              </li>
            ))}
          {list.map((c) => {
            const d = picked[c.slug]
            const ch = c.metrics?.change7d ?? null
            return (
              <li key={c.slug} className={cx('border-t border-line first:border-t-0', d && 'bg-surface')}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-3.5 md:px-5">
                  <input type="checkbox" checked={!!d} onChange={() => toggle(c.slug)} className="peer sr-only" />
                  <span
                    aria-hidden
                    className={cx(
                      'grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md border transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand/50',
                      d ? 'border-brand bg-brand-gradient text-white' : 'border-ink/25',
                    )}
                  >
                    {d && (
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 12.5 10 17 19 7" />
                      </svg>
                    )}
                  </span>
                  <CoinIcon p={c} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-bold">{c.name}</span>
                      {c.tier === 'v1' && (
                        <span className="inline-flex items-center rounded-full border border-line bg-brand/10 px-1.5 py-0.5 text-[10px] leading-none font-medium text-brand-dark uppercase">
                          V1
                        </span>
                      )}
                    </span>
                    <span className="block text-[13px] text-muted">{c.ticker ? `$${c.ticker}` : '—'}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-mono text-[14px] tabular-nums">{fmtPrice(c.metrics?.price) ?? '—'}</span>
                    <span className={cx('block font-mono text-[12.5px] tabular-nums', ch == null ? 'text-muted' : ch >= 0 ? 'text-success' : 'text-error')}>
                      {ch == null ? '—' : `${fmtPct(ch)} 7D`}
                    </span>
                  </span>
                </label>
                {d && (
                  <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 md:pl-[100px]">
                    <Field
                      label={`Amount${c.ticker ? ` (${c.ticker})` : ''}`}
                      value={d.amount}
                      placeholder="Optional"
                      onChange={(v) =>
                        setPicked((cur) => ({
                          ...cur,
                          [c.slug]: { ...cur[c.slug], amount: v },
                        }))
                      }
                    />
                    <Field
                      label="Entry price ($)"
                      value={d.entry}
                      placeholder={fmtPrice(c.metrics?.price) ?? 'Optional'}
                      onChange={(v) =>
                        setPicked((cur) => ({
                          ...cur,
                          [c.slug]: { ...cur[c.slug], entry: v },
                        }))
                      }
                    />
                  </div>
                )}
              </li>
            )
          })}
          {data && !list.length && <li className="px-5 py-8 text-center text-sm text-muted">No coin matches “{q}”.</li>}
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Amounts and entry prices stay in this browser. The entry price starts at today's price: change it to what you paid.
        </p>
      </section>

      {/* Sticky action bar (portal: stays on the viewport whatever the page animates) */}
      {createPortal(
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/80 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[760px] items-center justify-between gap-4 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:px-0">
            <span className="text-[15px] text-muted">
              <span className="font-bold text-ink">{count}</span> selected
            </span>
            <button
              onClick={save}
              disabled={!count}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-gradient px-7 text-base font-bold text-white transition hover:brightness-105 active:brightness-95 disabled:opacity-50"
            >
              Track these coins →
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}

function Field({ label, value, placeholder, onChange }: { label: string; value: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted uppercase">{label}</span>
      <input
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-10 w-full rounded-lg border border-line bg-surface px-3 font-mono text-[14px] text-ink outline-none placeholder:font-sans placeholder:text-muted focus:border-brand"
      />
    </label>
  )
}
