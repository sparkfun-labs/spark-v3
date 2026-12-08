import { useEffect, useState } from 'react'
import { Button, ChevronDown, cx } from './ui'

const NAV: { label: string; menu?: boolean; href?: string }[] = [
  { label: 'Invest', menu: true, href: '/discover' },
  { label: 'Ideas' },
  { label: 'Research', href: '/app' },
  { label: 'Learn', menu: true },
]

export function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'dark')
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('spark-theme', next)
    } catch {
      /* private mode */
    }
    setTheme(next)
  }
  return (
    <button
      onClick={toggle}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-surface-hover hover:text-ink"
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="10" cy="10" r="3.5" />
          <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M4 16l1.4-1.4M14.6 5.4 16 4" />
        </svg>
      ) : (
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M17 11.5A7 7 0 1 1 8.5 3a5.5 5.5 0 0 0 8.5 8.5Z" />
        </svg>
      )}
    </button>
  )
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cx(
        'fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300',
        scrolled || open ? 'border-line bg-bg/75 backdrop-blur-xl' : 'border-transparent',
      )}
    >
      <div className="mx-auto flex h-[68px] max-w-[1200px] items-center gap-8 px-5">
        <a href="#" aria-label="Spark home" className="shrink-0">
          <img src="/spark-logo.png" alt="Spark" className="h-6 w-auto" />
        </a>

        <nav className="hidden items-center gap-7 md:flex">
          {NAV.map((n) => (
            <a key={n.label} href={n.href ?? '#'} className="flex items-center gap-1 text-[15px] font-medium text-muted transition hover:text-ink">
              {n.label}
              {n.menu && <ChevronDown />}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <span className="hidden sm:block">
            <Button variant="ghost" size="sm">
              Log in
            </Button>
          </span>
          <Button size="sm" href="/discover">
            <span className="sm:hidden">Invest</span>
            <span className="hidden sm:inline">Start investing</span>
          </Button>
          <button
            className="grid h-9 w-9 place-items-center rounded-xl bg-surface-hover md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-label="Menu"
            aria-expanded={open}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M5 5l10 10M15 5 5 15" /> : <path d="M3.5 7h13M3.5 13h13" />}
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <div className="px-5 pb-5 md:hidden">
          {NAV.map((n) => (
            <a key={n.label} href={n.href ?? '#'} className="block border-b border-line py-3.5 text-lg font-bold">
              {n.label}
            </a>
          ))}
        </div>
      )}
    </header>
  )
}
