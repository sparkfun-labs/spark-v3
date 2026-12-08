import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eyebrow, cx } from '../../components/ui'
import { Card, ProjectIcon } from '../../components/track/bits'
import { label, useApi, useUser, type ProjectRow } from '../../lib/track'

type Config = { telegramBot: string | null; email: boolean; sources: Record<string, boolean> }

export default function Settings() {
  const { user, update, toggle, refresh } = useUser()
  const config = useApi<Config>('/api/config', { ttl: 300_000 })
  const projects = useApi<ProjectRow[]>('/api/projects')
  const [email, setEmail] = useState(user.email ?? '')
  const [wallet, setWallet] = useState(user.wallet ?? '')

  // Coming back from Telegram: check whether the link went through
  useEffect(() => {
    const f = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [refresh])

  const bot = config.data?.telegramBot
  const followed = (projects.data ?? []).filter((p) => user.follows.includes(p.slug))
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Eyebrow>Settings</Eyebrow>
        <h1 className="mt-1 text-[clamp(1.8rem,4vw,2.6rem)] leading-tight font-bold tracking-tight">your projects, your notifications.</h1>
        <p className="mt-2 text-sm text-muted">No account: your choices are kept in this browser, with an anonymous id.</p>
      </div>

      <Card title="Tracked coins" aside={<Link to="/app/track" className="font-bold text-brand">Edit</Link>}>
        {followed.length ? (
          <ul className="divide-y divide-line">
            {followed.map((p) => (
              <li key={p.slug} className="flex items-center gap-3 py-2.5">
                <ProjectIcon p={p} size="h-8 w-8" />
                <Link to={`/app/p/${p.slug}`} className="font-medium hover:underline">
                  {p.name}
                </Link>
                <span className="font-mono text-xs text-muted">{label(p)}</span>
                {!p.enabled && <span className="text-xs text-muted">figures only</span>}
                <button onClick={() => toggle(p.slug)} className="ml-auto text-sm text-muted hover:text-error">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No project followed.</p>
        )}
      </Card>

      <Card title="Notifications">
        <div className="space-y-5">
          <Toggle label="Weekly report" hint="On Monday, after review by the Spark team." on={user.notifyWeekly} set={(v) => update({ notifyWeekly: v })} />
          <Toggle label="Real-time alerts" hint="Only what cannot wait until Monday." on={user.notifyAlerts} set={(v) => update({ notifyAlerts: v })} />

          <div className="border-t border-line pt-5">
            <p className="font-medium">Telegram</p>
            {user.telegramLinked ? (
              <p className="mt-1 text-sm text-success">✓ Connected. Send /stop to the bot to stop.</p>
            ) : bot ? (
              <>
                <p className="mt-1 text-sm text-muted">Open the bot and press Start: it recognises you automatically.</p>
                <a
                  href={`https://t.me/${bot}?start=${user.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex h-10 items-center rounded-xl bg-telegram px-4 text-sm font-bold text-white"
                >
                  Connect Telegram
                </a>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">Coming soon.</p>
            )}
          </div>

          <div className="border-t border-line pt-5">
            <label htmlFor="email" className="font-medium">
              Email
            </label>
            {!config.data?.email && <p className="mt-1 text-sm text-muted">Email delivery is coming soon, you can already leave your address.</p>}
            <div className="mt-2 flex gap-2">
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand"
              />
              <button
                disabled={!emailOk && email !== ''}
                onClick={() => update({ email: email || null })}
                className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-bg disabled:opacity-40"
              >
                {user.email === (email || null) ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </Card>

      <Card title="Wallet (optional)">
        <p className="text-sm text-muted">To find the projects you hold automatically. Read only, nothing is signed.</p>
        <div className="mt-3 flex gap-2">
          <input
            value={wallet}
            onChange={(e) => setWallet(e.target.value.trim())}
            placeholder="Solana address"
            className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 font-mono text-sm outline-none focus:border-brand"
          />
          <button onClick={() => update({ wallet: wallet || null })} className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-bg">
            {user.wallet === (wallet || null) ? 'Saved' : 'Save'}
          </button>
        </div>
      </Card>

      <p className="text-xs text-muted">
        Anonymous id: <span className="font-mono">{user.id.slice(0, 8)}</span> ·{' '}
        <Link to="/app/admin" className="hover:text-ink">
          Spark team
        </Link>
      </p>
    </div>
  )
}

function Toggle({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-4">
      <span className="flex-1">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <button
        role="switch"
        aria-checked={on}
        onClick={() => set(!on)}
        className={cx('relative mt-1 h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-brand' : 'bg-surface-hover')}
      >
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  )
}
