import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eyebrow, cx } from '../../components/ui'
import { Card, ErrorNote, Loading } from '../../components/track/bits'
import { adminToken, ago, api, setAdminToken, useApi } from '../../lib/track'

type Status = {
  tasks: { name: string; period_key: string | null; cursor: number; last_run: string | null; last_ok: string | null; last_error: string | null; runs: number }[]
  taskNames: string[]
  counts: Record<string, number>
  settings: { key: string; value: string }[]
  watched: { symbol: string; mint: string | null; name: string | null; category: string | null; note: string | null }[]
  projects: {
    slug: string
    name: string
    ticker: string | null
    x: string | null
    team: string[]
    telegram: string | null
    telegramPublic: string | null
    telegramChatId: string | null
    searchTerms: string[]
    enabled: boolean
    tier: string
    kind: string
    status: string
  }[]
  noise: { noise: string; n: number }[]
}

const SETTING_LABELS: Record<string, string> = {
  alert_treasury_move_pct: 'Treasury alert: change in 24h (%)',
  alert_premium_below_pct: 'Price vs NAV alert: lower threshold (%)',
  alert_premium_drop_pts: 'Premium alert: drop over 7d (points)',
  alert_conviction_drop_pts: 'Conviction alert: drop over 7d (points)',
  alert_quality_exit_pct: 'Exit alert: share of position sold by a quality holder (%)',
  quality_hold_days: 'Long-term holder: minimum duration (days)',
  quality_max_reduction_pct: 'Long-term holder: max reduction allowed (%)',
  helius_top_holders: 'Helius: number of large holders analysed',
  holders_snapshot_size: 'Daily snapshot: number of holders',
}

export default function Admin() {
  const [token, setToken] = useState(adminToken() ?? '')
  const [saved, setSaved] = useState(!!adminToken())

  if (!saved)
    return (
      <div className="mx-auto max-w-md pt-10">
        <Eyebrow>Spark team</Eyebrow>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">admin access.</h1>
        <p className="mt-2 text-sm text-muted">The token is in the .dev.vars file (ADMIN_TOKEN). It stays in this browser.</p>
        <form
          className="mt-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setAdminToken(token.trim())
            setSaved(true)
          }}
        >
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 font-mono text-sm outline-none focus:border-brand"
            autoComplete="off"
          />
          <button className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-bg">Enter</button>
        </form>
      </div>
    )
  return (
    <Dashboard
      logout={() => {
        setAdminToken(null)
        setToken('')
        setSaved(false)
      }}
    />
  )
}

function Dashboard({ logout }: { logout: () => void }) {
  const { data, error, loading, reload } = useApi<Status>('/api/admin/status', { admin: true, ttl: 0 })
  const [running, setRunning] = useState<string | null>(null)
  const [log, setLog] = useState<unknown>(null)

  const run = async (tasks: string[]) => {
    setRunning(tasks.join(','))
    try {
      const r = await api<{ log: unknown }>('/api/admin/run', { method: 'POST', admin: true, body: JSON.stringify({ tasks }) })
      setLog(r.log)
      await reload()
    } catch (e) {
      setLog(String((e as Error).message))
    } finally {
      setRunning(null)
    }
  }

  if (loading && !data) return <Loading rows={6} />
  if (error)
    return (
      <div className="space-y-3">
        <ErrorNote error={error} retry={reload} />
        <button onClick={logout} className="text-sm font-bold text-brand">
          Change token
        </button>
      </div>
    )
  if (!data) return null
  const byName = new Map(data.tasks.map((t) => [t.name, t]))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Eyebrow>Spark team</Eyebrow>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">control room.</h1>
        </div>
        <div className="flex gap-3 text-sm">
          <Link to="/app/report" className="font-bold text-brand">
            Review the report
          </Link>
          <button onClick={logout} className="text-muted hover:text-ink">
            Log out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Object.entries(data.counts).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-card shadow-card px-4 py-3">
            <p className="font-mono text-[10.5px] tracking-wider text-muted uppercase">{k.replace(/_/g, ' ')}</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">{v.toLocaleString('en-US')}</p>
          </div>
        ))}
      </div>

      <Card title="Tasks" aside="cron every 10 min · budget of 45 calls per run">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left font-mono text-[10.5px] tracking-wider text-muted uppercase">
                <th className="pb-2 font-normal">Task</th>
                <th className="pb-2 font-normal">Last success</th>
                <th className="pb-2 font-normal">State</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {data.taskNames.map((n) => {
                const t = byName.get(n)
                return (
                  <tr key={n} className="border-t border-line">
                    <td className="py-2 font-mono text-xs">{n}</td>
                    <td className="py-2 text-muted">{t?.last_ok ? ago(t.last_ok) : 'never'}</td>
                    <td className="py-2 text-xs">
                      {t?.last_error ? (
                        <span className="text-error" title={t.last_error}>
                          {t.last_error.slice(0, 60)}
                        </span>
                      ) : t && t.cursor > 0 && !t.period_key ? (
                        <span className="text-brand">in progress ({t.cursor})</span>
                      ) : (
                        <span className="text-muted">{t?.period_key ?? '—'}</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <button disabled={!!running} onClick={() => run([n])} className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium hover:bg-surface-hover disabled:opacity-40">
                        {running === n ? '…' : 'Run'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {log != null && <pre className="mt-4 max-h-64 overflow-auto rounded-xl bg-surface p-3 font-mono text-[11px]">{JSON.stringify(log, null, 2)}</pre>}
      </Card>

      <Card title="Projects" aside="X, team, Telegram, search terms">
        <div className="space-y-2">
          {data.projects
            .filter((p) => p.status === 'active')
            .map((p) => (
              <ProjectEditor key={p.slug} p={p} onSaved={reload} />
            ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <SettingsEditor settings={data.settings} onSaved={reload} />
        <Card title="Filtered noise" aside="all projects">
          <ul className="space-y-1.5 text-sm">
            {data.noise.map((n) => (
              <li key={n.noise} className="flex justify-between">
                <span>{n.noise}</span>
                <span className="font-mono tabular-nums text-muted">{n.n}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Every filtered item can still be read in the project’s Sources tab (“Show filtered noise” box).</p>
        </Card>
      </div>

      <WatchedEditor watched={data.watched} onSaved={reload} />
    </div>
  )
}

function ProjectEditor({ p, onSaved }: { p: Status['projects'][number]; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({
    x: p.x ?? '',
    team: p.team.join(', '),
    telegram: p.telegram ?? '',
    telegramPublic: p.telegramPublic ?? '',
    telegramChatId: p.telegramChatId ?? '',
    searchTerms: p.searchTerms.join(', '),
  })
  const [busy, setBusy] = useState(false)
  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)

  const save = async (patch: Record<string, unknown>) => {
    setBusy(true)
    try {
      await api(`/api/admin/projects/${p.slug}`, { method: 'PUT', admin: true, body: JSON.stringify(patch) })
      onSaved()
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-line">
      <div className="flex items-center gap-3 px-3 py-2">
        <button onClick={() => setOpen(!open)} className="flex flex-1 items-center gap-2 text-left text-sm">
          <span className={cx('transition', open && 'rotate-90')}>›</span>
          <b>{p.name}</b>
          <span className="font-mono text-xs text-muted">{p.ticker}</span>
          <span className="text-xs text-muted">{p.kind}</span>
        </button>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={p.enabled} disabled={busy} onChange={(e) => save({ enabled: e.target.checked, tier: e.target.checked ? 'v1' : 'later' })} className="accent-brand" />
          full tracking
        </label>
      </div>
      {open && (
        <form
          className="grid gap-3 border-t border-line p-3 text-sm sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            void save({ x: f.x, team: split(f.team), telegram: f.telegram, telegramPublic: f.telegramPublic, telegramChatId: f.telegramChatId, searchTerms: split(f.searchTerms) })
          }}
        >
          {(
            [
              ['x', 'Project X account'],
              ['team', 'Team X accounts (comma separated)'],
              ['telegram', 'Telegram link'],
              ['telegramPublic', 'Public channel t.me/s (name)'],
              ['telegramChatId', 'Group chat id (collector whitelist)'],
              ['searchTerms', 'X search terms (comma separated)'],
            ] as const
          ).map(([k, l]) => (
            <label key={k} className="block">
              <span className="text-xs text-muted">{l}</span>
              <input
                value={f[k]}
                onChange={(e) => setF({ ...f, [k]: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2.5 font-mono text-xs outline-none focus:border-brand"
              />
            </label>
          ))}
          <div className="sm:col-span-2">
            <button disabled={busy} className="h-9 rounded-lg bg-ink px-4 text-sm font-bold text-bg disabled:opacity-40">
              {busy ? '…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

function SettingsEditor({ settings, onSaved }: { settings: Status['settings']; onSaved: () => void }) {
  const [v, setV] = useState(() => Object.fromEntries(settings.map((s) => [s.key, s.value])))
  const [busy, setBusy] = useState(false)
  return (
    <Card title="Thresholds" aside="to validate with Mathis">
      <form
        className="space-y-2.5"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await api('/api/admin/settings', { method: 'PUT', admin: true, body: JSON.stringify(v) })
            onSaved()
          } finally {
            setBusy(false)
          }
        }}
      >
        {settings.map((s) => (
          <label key={s.key} className="flex items-center gap-3 text-sm">
            <span className="flex-1">{SETTING_LABELS[s.key] ?? s.key}</span>
            <input
              value={v[s.key] ?? ''}
              onChange={(e) => setV({ ...v, [s.key]: e.target.value })}
              inputMode="decimal"
              className="h-8 w-20 rounded-lg border border-line bg-surface px-2 text-right font-mono text-xs outline-none focus:border-brand"
            />
          </label>
        ))}
        <button disabled={busy} className="mt-2 h-9 rounded-lg bg-ink px-4 text-sm font-bold text-bg disabled:opacity-40">
          {busy ? '…' : 'Save'}
        </button>
      </form>
    </Card>
  )
}

function WatchedEditor({ watched, onSaved }: { watched: Status['watched']; onSaved: () => void }) {
  const [f, setF] = useState({ symbol: '', mint: '', category: '' })
  const put = async (body: Record<string, unknown>) => {
    await api('/api/admin/watched', { method: 'PUT', admin: true, body: JSON.stringify(body) })
    onSaved()
  }
  return (
    <Card title="Tokens watched among large holders" aside="Helius">
      <table className="w-full text-sm">
        <tbody>
          {watched.map((w) => (
            <tr key={w.symbol} className="border-b border-line">
              <td className="py-1.5 font-bold">{w.symbol}</td>
              <td className="py-1.5 text-muted">{w.category}</td>
              <td className={cx('py-1.5 font-mono text-[11px]', w.mint ? 'text-muted' : 'text-brand')}>{w.mint ?? 'mint to be confirmed'}</td>
              <td className="py-1.5 text-right">
                <button onClick={() => put({ symbol: w.symbol, remove: true })} className="text-xs text-muted hover:text-error">
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!f.symbol) return
          await put(f)
          setF({ symbol: '', mint: '', category: '' })
        }}
      >
        {(['symbol', 'mint', 'category'] as const).map((k) => (
          <input
            key={k}
            value={f[k]}
            onChange={(e) => setF({ ...f, [k]: e.target.value })}
            placeholder={k === 'symbol' ? 'Symbol' : k === 'mint' ? 'Solana mint' : 'Category'}
            className={cx('h-9 rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus:border-brand', k === 'mint' ? 'flex-1 font-mono' : 'w-28')}
          />
        ))}
        <button className="h-9 rounded-lg bg-ink px-4 text-sm font-bold text-bg">Add / update</button>
      </form>
      <p className="mt-2 text-xs text-muted">Tokens without a mint are matched by symbol until a real mint is entered.</p>
    </Card>
  )
}
