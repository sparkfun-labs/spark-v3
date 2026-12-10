import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { cx } from '../../components/ui'
import { ErrorNote } from '../../components/track/bits'
import { CoinIcon } from '../../components/track/news'
import {
  ago,
  api,
  fmtNum,
  fmtPct,
  fmtPrice,
  fmtUsd,
  isSold,
  shortAddr,
  useApi,
  useHoldings,
  useUser,
  type Position,
  type ProjectRow,
  type WalletSync,
} from '../../lib/track'

type Draft = { amount: string }
type Row = WalletSync & { busy?: boolean }
const num = (s: string) => {
  const v = Number(s.replace(/[\s,]/g, ''))
  return s.trim() && Number.isFinite(v) && v >= 0 ? v : null
}
const isAddr = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim())
const MAX_WALLETS = 10

/** Fake amounts for the demo: no real holder's wallet is ever shown */
const DEMO = [12400, 1850, 52000, 21000]

export default function Setup() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const linked = params.get('wallet')
  const { user, update } = useUser()
  const { data, error, reload } = useApi<ProjectRow[]>('/api/projects')
  const coins = useMemo(() => (data ?? []).filter((p) => p.kind === 'ownership' && p.status === 'active'), [data])

  const [picked, setPicked] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(user.follows.map((s) => [s, { amount: user.positions?.[s]?.amount != null ? String(user.positions[s].amount) : '' }])),
  )
  const saved = useHoldings(linked ? [] : (user.wallets ?? []))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [demo, setDemo] = useState(!!user.demo)
  const [input, setInput] = useState(linked ?? '')
  const [note, setNote] = useState<{ error?: boolean; text: string } | null>(null)
  const [q, setQ] = useState('')

  // The saved wallets, with their balances, once the server has answered
  // and coins sold since they were picked unticked (still in the list to tick back)
  useEffect(() => {
    if (rows != null || !saved.data) return
    setRows(saved.data)
    const inWallets = new Set(saved.data.flatMap((w) => w.coins.map((c) => c.slug)))
    if (saved.data.some((w) => w.error)) return
    setPicked((cur) => Object.fromEntries(Object.entries(cur).filter(([s]) => !isSold(user.positions?.[s], inWallets.has(s)))))
  }, [rows, saved.data, user.positions])
  const list = rows ?? []

  // What each coin weighs across the wallets in the list
  const held = useMemo(() => {
    const out: Record<string, { balance: number; value: number | null; wallets: number }> = {}
    for (const w of list)
      for (const c of w.coins) {
        if (!coins.some((x) => x.slug === c.slug)) continue
        const cur = out[c.slug]
        out[c.slug] = cur
          ? {
              balance: cur.balance + c.balance,
              value: cur.value != null || c.value != null ? (cur.value ?? 0) + (c.value ?? 0) : null,
              wallets: cur.wallets + 1,
            }
          : { balance: c.balance, value: c.value, wallets: 1 }
      }
    return out
  }, [list, coins])

  const toggle = (s: string) =>
    setPicked((cur) => {
      const next = { ...cur }
      if (next[s]) delete next[s]
      else next[s] = { amount: '' }
      return next
    })

  const known = (w: WalletSync) => w.coins.filter((c) => coins.some((x) => x.slug === c.slug))
  const pick = (w: WalletSync, fresh = false) =>
    setPicked((cur) => {
      const next = fresh ? {} : { ...cur }
      for (const c of known(w)) next[c.slug] ??= { amount: '' }
      return next
    })

  /** Reads one wallet fresh from the server; fresh replaces the list and the selection (wallet links) */
  const addWallet = async (raw = input, fresh = false) => {
    const addr = raw.trim()
    if (!isAddr(addr)) return setNote({ error: true, text: 'This does not look like a Solana address.' })
    if (!fresh && list.some((w) => w.wallet === addr)) return setNote({ error: true, text: 'This wallet is already in the list.' })
    if (!fresh && list.length >= MAX_WALLETS) return setNote({ error: true, text: `Up to ${MAX_WALLETS} wallets.` })
    setRows((cur) => [...(fresh ? [] : (cur ?? [])), { wallet: addr, syncedAt: null, coins: [], busy: true }])
    setNote(null)
    try {
      const w = await api<WalletSync>(`/api/wallet/${addr}`)
      setRows((cur) => (cur ?? []).map((r) => (r.wallet === addr ? w : r)))
      pick(w, fresh || demo)
      setDemo(false)
      setInput('')
      const n = known(w).length
      setNote({
        text: n
          ? `Found ${n} ownership coin${n > 1 ? 's' : ''} in ${shortAddr(addr)}.`
          : `No ownership coins in ${shortAddr(addr)}. Pick them from the list below.`,
      })
    } catch (e) {
      setRows((cur) => (cur ?? []).filter((r) => r.wallet !== addr))
      setNote({ error: true, text: (e as Error).message })
    }
  }

  const refresh = async (addr: string) => {
    setRows((cur) => (cur ?? []).map((r) => (r.wallet === addr ? { ...r, busy: true } : r)))
    try {
      const w = await api<WalletSync>(`/api/wallet/${addr}`)
      setRows((cur) => (cur ?? []).map((r) => (r.wallet === addr ? w : r)))
      pick(w)
    } catch (e) {
      setRows((cur) => (cur ?? []).map((r) => (r.wallet === addr ? { ...r, busy: false } : r)))
      setNote({ error: true, text: (e as Error).message })
    }
  }

  // Removing a wallet unticks the coins only it held, unless an amount was typed for them
  const remove = (addr: string) => {
    const rest = list.filter((r) => r.wallet !== addr)
    const gone = list.find((r) => r.wallet === addr)
    setRows(rest)
    setPicked((cur) => {
      const next = { ...cur }
      for (const c of gone?.coins ?? []) if (!rest.some((r) => r.coins.some((x) => x.slug === c.slug)) && !next[c.slug]?.amount) delete next[c.slug]
      return next
    })
    setNote(null)
  }

  // Wallet link: read that wallet once the coin list is loaded, then drop the address from the URL
  useEffect(() => {
    if (!linked || !coins.length) return
    setParams({}, { replace: true })
    if (isAddr(linked)) void addWallet(linked, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, coins.length])

  const useDemo = () => {
    const sample = coins.filter((c) => c.tier === 'v1' && c.metrics?.price != null).slice(0, DEMO.length)
    setPicked(Object.fromEntries(sample.map((c, i) => [c.slug, { amount: String(DEMO[i]) }])))
    setRows([])
    setDemo(true)
    setInput('')
    setNote({ text: `Demo wallet: ${sample.length} coins with sample amounts.` })
  }

  const save = () => {
    const now = new Date().toISOString()
    const positions: Record<string, Position> = {}
    for (const [s, d] of Object.entries(picked))
      positions[s] = held[s] ? { amount: null, fromWallet: true, addedAt: user.positions?.[s]?.addedAt ?? now } : { amount: num(d.amount), addedAt: user.positions?.[s]?.addedAt ?? now }
    const wallets = demo ? [] : list.map((r) => r.wallet)
    update({ follows: Object.keys(picked), positions, wallets, wallet: wallets[0] ?? null, demo })
    nav('/app')
  }

  const shown = coins.filter((c) => {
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
        Add your wallets to find the ownership coins you hold, or pick them from the list. Read-only: Spark never asks you to sign anything.
      </p>

      {/* Wallets */}
      <section className="mt-8 rounded-2xl border border-line bg-card p-5 shadow-card md:p-6">
        <label htmlFor="wallet" className="text-[15px] font-bold">
          Your Solana wallets
        </label>
        <div className="mt-3 flex flex-col gap-2.5 md:flex-row">
          <input
            id="wallet"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addWallet()}
            placeholder="Paste a wallet address"
            spellCheck={false}
            autoComplete="off"
            className="h-12 w-full min-w-0 shrink-0 rounded-xl border border-line bg-surface px-4 font-mono text-[14px] text-ink outline-none placeholder:font-sans placeholder:text-muted focus:border-brand md:flex-1"
          />
          <button
            onClick={() => addWallet()}
            disabled={!input.trim() || !coins.length || list.some((r) => r.busy)}
            className="h-12 shrink-0 rounded-xl bg-ink px-5 text-[15px] font-bold text-bg transition hover:bg-ink/85 disabled:opacity-40"
          >
            Add wallet
          </button>
        </div>

        {list.length > 0 && (
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line">
            {list.map((r) => {
              const n = known(r).length
              return (
                <li key={r.wallet} className="flex items-center gap-3 bg-surface px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[14px]">{shortAddr(r.wallet)}</p>
                    <p className="text-[12.5px] text-muted">
                      {r.busy ? 'Reading balances…' : r.error ? r.error : `${n} coin${n === 1 ? '' : 's'}${r.syncedAt ? ` · synced ${ago(r.syncedAt)}` : ''}`}
                    </p>
                  </div>
                  <button
                    onClick={() => refresh(r.wallet)}
                    disabled={r.busy}
                    className="inline-flex h-8 shrink-0 items-center rounded-lg bg-surface-hover px-3 text-[13px] font-bold text-ink transition hover:bg-ink/10 disabled:opacity-40"
                  >
                    {r.busy ? '…' : 'Refresh'}
                  </button>
                  <button
                    onClick={() => remove(r.wallet)}
                    disabled={r.busy}
                    aria-label={`Remove ${shortAddr(r.wallet)}`}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-hover hover:text-ink disabled:opacity-40"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
          <span className={cx(note?.error ? 'text-error' : 'text-muted')}>
            {note?.text ??
              (rows == null && (user.wallets ?? []).length
                ? 'Loading your wallets…'
                : 'Add one or more wallets. Balances are resynced each time you open Spark. Nobody else sees your wallets.')}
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
          {shown.map((c) => {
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
                {d &&
                  (held[c.slug] ? (
                    <p className="px-4 pb-4 text-[13.5px] text-muted md:pl-[100px]">
                      In your wallets: <span className="font-mono text-ink tabular-nums">{fmtNum(+held[c.slug].balance.toFixed(2))}</span>
                      {c.ticker ? ` ${c.ticker}` : ''}
                      {held[c.slug].value != null && ` · ${fmtUsd(held[c.slug].value)}`}
                      {held[c.slug].wallets > 1 && ` · ${held[c.slug].wallets} wallets`}
                    </p>
                  ) : (
                    <div className="px-4 pb-4 md:max-w-[340px] md:pl-[100px]">
                      <Field
                        label={`Amount${c.ticker ? ` (${c.ticker})` : ''}`}
                        value={d.amount}
                        placeholder="Optional"
                        onChange={(v) => setPicked((cur) => ({ ...cur, [c.slug]: { amount: v } }))}
                      />
                    </div>
                  ))}
              </li>
            )
          })}
          {data && !shown.length && <li className="px-5 py-8 text-center text-sm text-muted">No coin matches “{q}”.</li>}
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Coins found in your wallets use their live balance. For a coin picked by hand, you can type the amount you hold: it stays in this browser.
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
