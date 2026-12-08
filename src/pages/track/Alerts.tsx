import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eyebrow, cx } from '../../components/ui'
import { AlertRow, Empty, ErrorNote, Loading } from '../../components/track/bits'
import { useApi, useUser, type Alert } from '../../lib/track'

export default function Alerts() {
  const { user } = useUser()
  const [all, setAll] = useState(!user.follows.length)
  const path = all ? '/api/alerts' : `/api/alerts?slugs=${user.follows.join(',')}`
  const { data, error, loading, reload } = useApi<Alert[]>(path)

  return (
    <div className="max-w-3xl">
      <Eyebrow>Alerts</Eyebrow>
      <h1 className="mt-1 text-[clamp(1.8rem,4vw,2.6rem)] leading-tight font-bold tracking-tight">what could not wait until Monday.</h1>
      <p className="mt-2 text-muted">
        New governance proposal, treasury moving more than 10% in 24h, price falling below NAV, conviction drop, quality holders exiting, critical message
        from the team.{' '}
        <Link to="/app/settings" className="font-bold text-brand">
          Get them on Telegram or by email
        </Link>
      </p>
      <div className="mt-5 flex gap-1 text-sm">
        {(
          [
            [false, 'My projects'],
            [true, 'All projects'],
          ] as const
        ).map(([v, l]) => (
          <button
            key={l}
            disabled={!v && !user.follows.length}
            onClick={() => setAll(v)}
            className={cx('rounded-lg px-3 py-1.5 font-medium disabled:opacity-40', all === v ? 'bg-ink text-bg' : 'bg-surface text-muted')}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="mt-5">
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorNote error={error} retry={reload} />
        ) : !data?.length ? (
          <Empty>No alerts for now. That is rather a good sign.</Empty>
        ) : (
          <ul className="space-y-3 rounded-2xl border border-line bg-card shadow-card p-5 shadow-card">
            {data.map((a) => (
              <AlertRow key={a.id} a={a} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
