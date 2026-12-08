import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eyebrow, cx } from '../../components/ui'
import { Card, Empty, ErrorNote, Loading, ProjectIcon, Sourced } from '../../components/track/bits'
import { THEMES, adminToken, api, fmtDate, label, useApi, useUser, type Report as R, type Theme } from '../../lib/track'

type ReportView = R & { approvedAt: string | null; generatedAt?: string }

export default function Report() {
  const { user } = useUser()
  const isAdmin = !!adminToken()
  const [mine, setMine] = useState(user.follows.length > 0)
  const follows = mine && user.follows.length ? `&follows=${user.follows.join(',')}` : ''
  const { data, error, loading, reload } = useApi<{ report: ReportView | null; pendingReview?: boolean }>(`/api/report?x=1${follows}`, { admin: isAdmin })
  const [busy, setBusy] = useState<string | null>(null)
  const r = data?.report

  const act = async (what: 'approve' | 'send') => {
    if (!r) return
    if (what === 'send' && !confirm('Send the report to all subscribers (Telegram and email)?')) return
    setBusy(what)
    try {
      const res = await api<{ sent?: number }>(`/api/admin/reports/${r.id}/${what}`, { method: 'POST', admin: true })
      if (what === 'send') alert(`Report sent to ${res.sent ?? 0} subscribers.`)
      await reload()
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <Eyebrow>Weekly report</Eyebrow>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] leading-tight font-bold tracking-tight">
          {r ? `week of ${fmtDate(r.start)} to ${fmtDate(r.end)}.` : 'this week’s report.'}
        </h1>
        {user.follows.length > 0 && (
          <div className="flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm">
            {(
              [
                [true, 'My projects'],
                [false, 'All projects'],
              ] as const
            ).map(([v, l]) => (
              <button key={l} onClick={() => setMine(v)} className={cx('rounded-lg px-3 py-1.5 font-medium', mine === v ? 'bg-card shadow-card' : 'text-muted')}>
                {l}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6">
        {loading && !data ? (
          <Loading rows={4} />
        ) : error ? (
          <ErrorNote error={error} retry={reload} />
        ) : !r ? (
          <Empty>
            {data?.pendingReview
              ? 'This week’s report is ready and under review. It will be published once approved.'
              : 'No report published yet. The first one is generated on Monday morning.'}
          </Empty>
        ) : (
          <div className="space-y-6">
            {r.status === 'draft' && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand/40 bg-brand/8 px-5 py-4">
                <div className="flex-1 text-sm">
                  <b>Draft to review.</b> Nothing goes out until it is approved. Check each sentence against its sources.
                  {r.engine === 'rules' && ' Generated without AI (no Claude key): rewrite before sending.'}
                </div>
                <button disabled={!!busy} onClick={() => act('approve')} className="h-9 rounded-lg bg-brand-gradient px-4 text-sm font-bold text-white disabled:opacity-50">
                  {busy === 'approve' ? '…' : 'Approve'}
                </button>
              </div>
            )}
            {r.status === 'approved' && isAdmin && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-success/40 bg-success/8 px-5 py-4">
                <div className="flex-1 text-sm">
                  <b>Approved</b> {r.approvedAt && `on ${fmtDate(r.approvedAt, true)}`}. Visible on the site, not sent yet.
                </div>
                <button disabled={!!busy} onClick={() => act('send')} className="h-9 rounded-lg bg-ink px-4 text-sm font-bold text-bg disabled:opacity-50">
                  {busy === 'send' ? '…' : 'Send to subscribers'}
                </button>
              </div>
            )}

            {r.headline && (
              <Card title="What moved the most">
                <div className="text-[17px] leading-relaxed">
                  <Sourced line={r.headline} facts={r.projects.find((b) => b.data.slug === r.headline!.slug)?.facts ?? []} />
                </div>
              </Card>
            )}

            {r.projects.map((b) => (
              <Card
                key={b.data.slug}
                title={
                  <Link to={`/app/p/${b.data.slug}`} className="flex items-center gap-2.5 hover:underline">
                    <ProjectIcon p={{ image: null, name: b.data.name, ticker: b.data.ticker }} size="h-7 w-7" />
                    {b.data.name} <span className="font-mono text-xs font-normal text-muted">{label(b.data)}</span>
                  </Link>
                }
                aside={b.engine === 'rules' ? 'no AI' : undefined}
              >
                <dl className="grid gap-4 text-[14.5px] leading-relaxed md:grid-cols-3">
                  {(
                    [
                      ['What changed', b.changed],
                      ['What is debated', b.debated],
                      ['What is next', b.next],
                    ] as const
                  ).map(([t, line]) => (
                    <div key={t}>
                      <dt className="font-mono text-[10.5px] tracking-wider text-muted uppercase">{t}</dt>
                      <dd className="mt-1">
                        <Sourced line={line} facts={b.facts} />
                      </dd>
                    </div>
                  ))}
                </dl>
                {b.themes.length > 0 && (
                  <details className="mt-4 border-t border-line pt-3">
                    <summary className="cursor-pointer text-sm font-medium text-muted hover:text-ink">Detail by theme</summary>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      {b.themes.map((t) => (
                        <div key={t.theme}>
                          <p className="font-mono text-[10.5px] tracking-wider text-muted uppercase">{THEMES[t.theme as Theme] ?? t.theme}</p>
                          <ul className="mt-1 space-y-2 text-[14px]">
                            {t.points.map((l, i) => (
                              <li key={i}>
                                <Sourced line={l} facts={b.facts} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </Card>
            ))}

            <Card title="What to watch next week">
              {r.watch.length ? (
                <ul className="divide-y divide-line text-sm">
                  {r.watch.map((w, i) => (
                    <li key={i} className="flex gap-3 py-2">
                      <span className="w-24 shrink-0 font-mono text-xs text-muted">{fmtDate(w.date) ?? 'date tbc'}</span>
                      <span className="font-mono text-xs font-medium">{w.name}</span>
                      {w.url ? (
                        <a href={w.url} target="_blank" rel="noreferrer" className="hover:underline">
                          {w.text}
                        </a>
                      ) : (
                        <span>{w.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nothing scheduled in the next ten days.</Empty>
              )}
            </Card>
          </div>
        )}
      </div>
      <PastReports />
    </div>
  )
}

function PastReports() {
  const { data } = useApi<{ id: number; week: string; status: string; created_at: string }[]>('/api/reports', { admin: !!adminToken() })
  if (!data || data.length < 2) return null
  return (
    <p className="mt-8 text-sm text-muted">
      Previous reports:{' '}
      {data.slice(1).map((r, i) => (
        <span key={r.id}>
          {i > 0 && ' · '}
          {r.week}
          {r.status === 'draft' && ' (draft)'}
        </span>
      ))}
    </p>
  )
}
