import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../ui'
import { THEMES, api, fmtNum, fmtUsd, shortDate, type News, type Source, type Theme } from '../../lib/track'

/* ---------- Theme tag (GOVERNANCE, PRODUCT, ...) ---------- */

// justspark.fun badges: brand, success and neutral tones, plus error for risk
const TAG: Record<string, string> = {
  governance: 'bg-brand/10 text-brand-dark',
  treasury: 'bg-success/10 text-success',
  risk: 'bg-error/10 text-error',
  product: 'bg-surface-hover text-ink',
  community: 'bg-surface-hover text-muted',
  team: 'bg-surface-hover text-muted',
}

export const themeName = (t: string) => THEMES[t as Theme] ?? t

export function ThemeTag({ theme, className }: { theme: string; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full border border-line px-2 py-1 text-xs leading-none font-medium uppercase',
        TAG[theme] ?? TAG.community,
        className,
      )}
    >
      {themeName(theme)}
    </span>
  )
}

/* ---------- Coin icon (round, falls back to the ticker) ---------- */

export function CoinIcon({ p, size = 40 }: { p: { image: string | null; name: string; ticker?: string | null }; size?: number }) {
  const [broken, setBroken] = useState(false)
  const style = { width: size, height: size }
  if (p.image && !broken)
    return <img src={p.image} alt="" style={style} onError={() => setBroken(true)} className="shrink-0 rounded-full bg-surface object-cover" />
  return (
    <span style={{ ...style, fontSize: Math.max(9, size * 0.24) }} className="grid shrink-0 place-items-center rounded-full bg-art font-bold text-brand">
      {(p.ticker ?? p.name).slice(0, 4).toUpperCase()}
    </span>
  )
}

/* ---------- News card ---------- */

export function NewsCard({ n, onSource }: { n: News; onSource: () => void }) {
  return (
    <article className="flex flex-col rounded-2xl border border-line bg-card shadow-card p-5 md:p-6">
      <div className="flex items-center gap-2.5">
        <ThemeTag theme={n.theme} />
        {n.date && <span className="text-[13px] text-muted">{shortDate(n.date)}</span>}
      </div>
      <h3 className="mt-3.5 text-lg leading-snug font-bold">
        {themeName(n.theme)} · {n.title}
      </h3>
      <ul className="mt-3.5 flex-1 space-y-1.5">
        {n.bullets.map((b, i) => (
          <li key={i} className="relative pl-4 text-[14px] leading-relaxed text-ink/85">
            <span className="absolute top-[0.6em] left-0 h-1.5 w-1.5 rounded-full bg-brand" />
            {b}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="min-w-0 text-[13px] text-muted">{n.label}</span>
        {n.sources[0] && (
          <button onClick={onSource} className="shrink-0 text-[13.5px] font-bold text-brand hover:underline">
            View source →
          </button>
        )}
      </div>
    </article>
  )
}

/* ---------- Source: bottom sheet on mobile, centred modal on desktop ---------- */

const KIND: Record<Source['type'], string> = {
  proposal: 'Governance proposal',
  tweet: 'Post on X',
  telegram: 'Telegram message',
  note: 'Note',
}

export function SourceSheet({ slug, news, onClose }: { slug: string; news: News; onClose: () => void }) {
  const [src, setSrc] = useState<Source | null>(null)
  const [error, setError] = useState<string | null>(null)
  const id = news.sources[0]

  useEffect(() => {
    let live = true
    api<Source>(`/api/projects/${slug}/source?id=${encodeURIComponent(id)}`)
      .then((s) => live && setSrc(s))
      .catch((e) => live && setError((e as Error).message))
    return () => {
      live = false
    }
  }, [slug, id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal aria-label="Source">
      <div className="fade absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="sheet relative max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card shadow-card p-5 pb-8 shadow-float md:max-w-[640px] md:rounded-2xl md:p-7">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15 md:hidden" />
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">Source · {src ? KIND[src.type] : 'loading'}</p>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-full bg-surface-hover text-ink transition hover:bg-surface-hover"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-card shadow-card p-5">
          {error ? (
            <p className="text-sm text-muted">The original could not be loaded ({error}).</p>
          ) : !src ? (
            <div className="space-y-3">
              <div className="h-4 w-1/3 animate-pulse rounded bg-surface-hover" />
              <div className="h-6 w-4/5 animate-pulse rounded bg-surface-hover" />
              <div className="h-16 animate-pulse rounded bg-surface" />
            </div>
          ) : (
            <SourceBody s={src} />
          )}
        </div>

        <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="min-w-0 text-[13px] text-muted">Summary on Spark: “{news.title}”</p>
          {src?.url && (
            <a href={src.url} target="_blank" rel="noreferrer" className="shrink-0 text-[14px] font-bold text-brand hover:underline">
              {src.type === 'proposal' ? 'Open proposal' : src.type === 'tweet' ? 'Open on X' : src.type === 'telegram' ? 'Open in Telegram' : 'Open'} ↗
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

const plural = (n: number, one: string, many = one + 's') => `${fmtNum(n)} ${n === 1 ? one : many}`

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-surface px-3.5 py-3">
      <div className="text-[17px] font-bold capitalize">{children}</div>
      <div className="mt-0.5 text-xs font-medium text-muted uppercase">{label}</div>
    </div>
  )
}

function SourceBody({ s }: { s: Source }) {
  if (s.type === 'proposal') {
    const live = s.status === 'live'
    const when = live
      ? s.endsAt
        ? `Closes ${shortDate(s.endsAt)}`
        : 'Vote open'
      : s.endsAt
        ? `Ended ${new Date(s.endsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
        : null
    return (
      <>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded-full border border-line bg-brand/10 px-2 py-1 text-xs leading-none font-medium text-brand-dark uppercase">
            Proposal
          </span>
          <span className="text-[13px] text-muted">
            {s.venue}
            {when && ` · ${when}`}
          </span>
        </div>
        <h4 className="mt-3 text-[20px] leading-snug font-bold md:text-[22px]">{s.title}</h4>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Tile label="Outcome">{live ? 'Open' : s.outcome}</Tile>
          <Tile label="Traders">{fmtNum(s.traders) ?? '—'}</Tile>
          <Tile label="Volume">{fmtUsd(s.volume) ?? '—'}</Tile>
        </div>
      </>
    )
  }
  if (s.type === 'tweet') {
    return (
      <>
        <div className="flex items-center gap-3">
          {s.avatar ? (
            <img src={s.avatar} alt="" className="h-10 w-10 rounded-full bg-surface object-cover" />
          ) : (
            <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-hover text-sm font-bold">{(s.name ?? s.handle ?? '?').slice(0, 1)}</span>
          )}
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold">{s.name ?? s.handle}</p>
            <p className="truncate text-[13px] text-muted">
              {s.handle && `@${s.handle} · `}
              {shortDate(s.ts)}
            </p>
          </div>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed whitespace-pre-wrap text-ink/85">{s.text}</p>
        <p className="mt-4 flex gap-5 text-[13px] text-muted">
          <span>{plural(s.replies, 'reply', 'replies')}</span>
          <span>{plural(s.reposts, 'repost')}</span>
          <span>{plural(s.likes, 'like')}</span>
        </p>
      </>
    )
  }
  if (s.type === 'telegram') {
    return (
      <>
        <p className="text-[13px] text-muted">
          {[s.group, s.author].filter(Boolean).join(' · ')}
          {` · ${shortDate(s.ts)}`}
        </p>
        <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-wrap text-ink/85">{s.text}</p>
      </>
    )
  }
  return (
    <>
      <p className="text-[13px] text-muted">
        {s.label} · {shortDate(s.ts)}
      </p>
      <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-wrap text-ink/85">{s.text}</p>
    </>
  )
}
