import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { cx } from '../../components/ui'
import { ErrorNote } from '../../components/track/bits'
import { CoinIcon, NewsCard, SourceSheet } from '../../components/track/news'
import { NA, fmtDate, fmtNum, fmtPct, fmtPrice, fmtUsd, useApi, useUser, utcStamp, type News } from '../../lib/track'
import { LevelDetail, LevelSources, PriceChart, ProposalList, type Detail } from './ProjectDetail'

const LINK_NAMES: Record<string, string> = { dune: 'Dune dashboard', defillama: 'DefiLlama', website: 'Website', docs: 'Docs', github: 'GitHub', discord: 'Discord' }
const linkName = (k: string) => LINK_NAMES[k.toLowerCase()] ?? k.charAt(0).toUpperCase() + k.slice(1)
const tone = (v: number | null | undefined) => (v == null ? '' : v >= 0 ? 'text-success' : 'text-error')

export default function Project() {
  const { slug = '' } = useParams()
  const { hash } = useLocation()
  const { data, error, loading, reload } = useApi<Detail>(`/api/projects/${slug}`)
  const { user, toggle, update } = useUser()
  const [open, setOpen] = useState<News | null>(null)

  // Arriving from a wallet row: jump to the news
  useEffect(() => {
    if (data && hash === '#news') document.getElementById('news')?.scrollIntoView({ block: 'start' })
  }, [data, hash])

  if (error && !data) return <ErrorNote error={error} retry={reload} />
  if (loading && !data) return <Skeleton />
  if (!data) return null

  const { project: p, metrics: m } = data
  const following = user.follows.includes(p.slug)
  const conv = data.conviction[0]
  const convReady = conv?.method === 'snapshots' && conv.lt_supply_pct != null
  // One figure: the low end of the range, rounded down ("+36 months")
  const runway = m?.runway_min != null ? `+${Math.floor(m.runway_min)} month${Math.floor(m.runway_min) === 1 ? '' : 's'}` : null
  const pills: [string, string][] = [
    ...(p.x ? [['X account', `https://x.com/${p.x}`] as [string, string]] : []),
    ...(p.telegram ? [['Telegram', p.telegram] as [string, string]] : []),
    ...Object.entries(p.links).map(([k, v]) => [linkName(k), v] as [string, string]),
  ]

  return (
    <div>
      <Link to="/app" className="inline-flex items-center gap-2 text-[15px] text-muted transition hover:text-ink">
        <span aria-hidden>‹</span> My wallet
      </Link>

      {/* Header */}
      <header className="mt-6 flex flex-col gap-5 md:mt-8 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 items-center gap-4 md:gap-5">
          <CoinIcon p={p} size={64} />
          <div className="min-w-0">
            <p className="text-[14px] text-muted">{p.ticker ? `$${p.ticker}` : p.kind === 'dao' ? 'DAO' : ''}</p>
            <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-none font-bold">{p.name}</h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          {pills.map(([t, href]) => (
            <a key={href} href={href} target="_blank" rel="noreferrer" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-surface-hover px-4 text-sm font-bold text-ink transition hover:bg-ink/10">
              {t}
            </a>
          ))}
          <button
            onClick={() => {
              if (following) {
                const { [p.slug]: _, ...rest } = user.positions ?? {}
                update({ positions: rest })
              }
              toggle(p.slug)
            }}
            aria-pressed={following}
            className={cx(
              'inline-flex h-9 items-center rounded-xl px-4 text-sm font-bold transition',
              following ? 'bg-surface-hover text-muted hover:text-ink' : 'bg-brand-gradient text-white hover:brightness-105',
            )}
          >
            {following ? '✓ Tracking' : '+ Track this coin'}
          </button>
        </div>
      </header>
      {p.tagline && <p className="mt-4 max-w-[680px] text-[15px] leading-relaxed text-muted">{p.tagline}</p>}

      {/* Figures, in three groups */}
      <section className="mt-12 md:mt-16">
        <Group title="Prices" note={m ? `01Resolved figures as of ${utcStamp(m.ts)}.` : 'No 01Resolved figures for this coin yet.'}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Price" v={fmtPrice(m?.price)} />
            <Tile label="Price 7D" v={fmtPct(m?.change7d)} className={tone(m?.change7d)} />
            <Tile label="NAV per token" v={fmtPrice(m?.nav_as)} />
            <Tile label="Price vs NAV" v={fmtPct(m?.premium_pct)} />
          </div>
          <div className="mt-3">
            <PriceChart data={data} />
          </div>
        </Group>

        <Group title="Treasury">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Treasury" v={fmtUsd(m?.nav)} />
            <Tile label="Runway" v={runway} />
          </div>
        </Group>

        <Group title="Holders" note={!convReady ? `Conviction needs a few weeks of holder history.${data.firstSnapshot ? ` Collection started on ${fmtDate(data.firstSnapshot)}.` : ''}` : undefined}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Holders" v={fmtNum(m?.holders)} />
            <Tile label="Holders 7D" v={data.holders7d == null ? null : `${data.holders7d > 0 ? '+' : ''}${fmtNum(data.holders7d)}`} className={tone(data.holders7d)} />
            <Tile label="Conviction" v={convReady ? `${conv.lt_supply_pct!.toFixed(0)}%` : null} />
          </div>
        </Group>
      </section>

      {/* News */}
      <section id="news" className="mt-14 scroll-mt-24 md:mt-20">
        <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:gap-4">
          <h2 className="text-2xl leading-tight font-bold md:text-[32px]">Latest news</h2>
          <p className="text-[15px] text-muted">Summarised in bullet points. Open a card to see the original source.</p>
        </div>
        {data.news.length ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {data.news.map((n, i) => (
              <NewsCard key={i} n={n} onSource={() => setOpen(n)} />
            ))}
          </div>
        ) : (
          <p className="mt-6 rounded-2xl border border-dashed border-line px-5 py-10 text-center text-[15px] text-muted">
            {p.enabled ? 'Nothing notable in the last 30 days.' : 'Spark only follows 01Resolved figures for this coin for now: no posts or messages are summarised.'}
          </p>
        )}
      </section>

      {/* Governance */}
      <section className="mt-14 md:mt-20">
        <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:gap-4">
          <h2 className="text-2xl leading-tight font-bold md:text-[32px]">Latest proposals</h2>
          <p className={cx('text-[15px]', data.liveVotes ? 'text-brand' : 'text-muted')}>
            {data.liveVotes > 0 ? `${data.liveVotes} vote${data.liveVotes > 1 ? 's' : ''} open right now.` : 'Decision markets, newest first.'}
          </p>
        </div>
        <div className="mt-6 rounded-2xl border border-line bg-card p-5 shadow-card md:p-6">
          <ProposalList proposals={data.proposals.slice(0, 6)} />
        </div>
      </section>

      {/* Everything else, folded */}
      <details className="group mt-14 rounded-2xl border border-line bg-card shadow-card md:mt-20">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 md:px-6 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="text-lg font-bold">More data</span>
            <span className="ml-3 text-[14px] text-muted">Themes, treasury, conviction, team, revenue, sources</span>
          </span>
          <span className="text-muted transition group-open:rotate-90" aria-hidden>
            ›
          </span>
        </summary>
        <div className="space-y-6 border-t border-line p-4 md:p-6">
          <LevelDetail data={data} />
          <LevelSources slug={p.slug} counts={data.sources7d} enabled={p.enabled} />
        </div>
      </details>

      {open && <SourceSheet slug={p.slug} news={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="mt-10 first:mt-0">
      <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:gap-4">
        <h2 className="text-xl leading-tight font-bold md:text-2xl">{title}</h2>
        {note && <p className="text-[14px] text-muted">{note}</p>}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  )
}

function Tile({ label, v, className, empty }: { label: string; v: string | null | undefined; className?: string; empty?: string }) {
  return (
    <div className="flex min-h-[118px] flex-col justify-between rounded-2xl border border-line bg-card shadow-card p-4 md:min-h-[128px] md:p-5">
      {v != null ? (
        <p className={cx('text-[clamp(1.25rem,2.2vw,1.625rem)] leading-tight font-bold tabular-nums', className)}>{v}</p>
      ) : (
        <p className="text-[15px] leading-snug text-muted">{empty ?? NA}</p>
      )}
      <p className="mt-3 text-xs font-medium text-muted uppercase">{label}</p>
    </div>
  )
}

function Skeleton(): ReactNode {
  return (
    <div className="animate-pulse">
      <div className="h-4 w-24 rounded bg-surface" />
      <div className="mt-8 flex items-center gap-4">
        <div className="h-16 w-16 rounded-full bg-surface" />
        <div className="h-12 w-64 rounded bg-surface" />
      </div>
      <div className="mt-16 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="h-[118px] rounded-2xl bg-surface" />
        ))}
      </div>
    </div>
  )
}
