import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { ThemeToggle } from '../Navbar'
import { cx } from '../ui'
import { useApi, useUser, type Alert } from '../../lib/track'

const NAV = [
  ['/app/track', 'Track coins'],
  ['/app', 'My wallet'],
] as const

/** Same header as justspark.fun: logo, bold text nav, theme toggle */
export function TrackShell() {
  const { user } = useUser()
  const alerts = useApi<Alert[]>(user.follows.length ? `/api/alerts?slugs=${user.follows.join(',')}` : null)
  const recent = (alerts.data ?? []).filter((a) => Date.now() - Date.parse(a.ts) < 7 * 86400000).length
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className="min-h-screen">
      <header
        className={cx(
          'sticky top-0 z-40 border-b transition-colors duration-300',
          scrolled ? 'border-line bg-bg/80 backdrop-blur-xl' : 'border-transparent bg-bg',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1072px] items-center gap-4 px-5 md:h-[72px] md:gap-8">
          <Link to="/" aria-label="Spark home" className="shrink-0">
            <img src="/spark-logo.png" alt="Spark" className="h-6 w-auto md:h-7" />
          </Link>
          <nav className="flex flex-1 items-center gap-4 md:gap-6">
            {NAV.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) => cx('text-base font-bold whitespace-nowrap transition md:text-lg', isActive ? 'text-ink' : 'text-muted hover:text-ink')}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <NavLink
              to="/app/alerts"
              aria-label={recent ? `Alerts, ${recent} this week` : 'Alerts'}
              className={({ isActive }) =>
                cx('relative grid h-9 w-9 place-items-center rounded-xl transition hover:bg-surface-hover hover:text-ink', isActive ? 'bg-surface-hover text-ink' : 'text-muted')
              }
            >
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {recent > 0 && <span className="live-dot absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand" />}
            </NavLink>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="page-enter mx-auto max-w-[1072px] px-5 pt-8 pb-24 md:pt-12">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-[1072px] px-5 pb-10 text-xs leading-relaxed text-muted">
        Data: 01Resolved (treasury, NAV, holders, governance), X, Telegram, Helius. Spark summarises, it does not advise: nothing here is investment advice.
      </footer>
    </div>
  )
}
