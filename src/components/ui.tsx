import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ---------- Icons (Spark Figma set) ---------- */

type IconProps = { className?: string }
const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const ArrowRight = ({ className = 'h-4 w-4' }: IconProps) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden="true" {...stroke}>
    <path d="M3.333 8h9.334M8 12.667 12.667 8 8 3.333" />
  </svg>
)

export const ChevronDown = ({ className = 'h-3.5 w-3.5' }: IconProps) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden="true" {...stroke}>
    <path d="M4 6l4 4 4-4" />
  </svg>
)

export const Sparkle = ({ className = 'h-3 w-3' }: IconProps) => (
  <svg viewBox="0 0 12 12" className={className} aria-hidden="true" {...stroke} strokeWidth={1.4}>
    <path d="M5.508 1.407a.5.5 0 0 1 .983 0l.526 2.779a1 1 0 0 0 .797.797l2.779.526a.5.5 0 0 1 0 .982l-2.779.526a1 1 0 0 0-.797.797l-.526 2.779a.5.5 0 0 1-.982 0l-.526-2.779a1 1 0 0 0-.797-.797l-2.779-.526a.5.5 0 0 1 0-.982l2.779-.526a1 1 0 0 0 .797-.797l.525-2.779Z" />
  </svg>
)

export const Check = ({ className = 'h-3.5 w-3.5' }: IconProps) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden="true" {...stroke}>
    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
  </svg>
)

export const Cross = ({ className = 'h-3.5 w-3.5' }: IconProps) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden="true" {...stroke}>
    <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
  </svg>
)

export const Shield = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

export const Search = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
)

export const Scale = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
    <path d="M12 3v18M7 21h10M3 7h18M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z" />
  </svg>
)

export const Apple = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
    <path d="M16.37 12.62c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.47.02-2.83.86-3.59 2.18-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.73 2.2 1.1-.05 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.3-.88-2.32-3.5zM14.2 6.16c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.64-1.05 1.68-.92 2.67.97.08 1.96-.49 2.56-1.22z" />
  </svg>
)

export const Android = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
    <path d="M17.6 9.48l1.84-3.18a.38.38 0 0 0-.66-.38l-1.86 3.22a11.4 11.4 0 0 0-9.84 0L5.22 5.92a.38.38 0 0 0-.66.38L6.4 9.48A10.8 10.8 0 0 0 1 18h22a10.8 10.8 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
  </svg>
)

export const Globe = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg viewBox="0 0 20 20" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="10" cy="10" r="8.5" />
    <path d="M1.5 10h17M10 1.5c2.2 2.3 3.3 5.1 3.3 8.5s-1.1 6.2-3.3 8.5c-2.2-2.3-3.3-5.1-3.3-8.5s1.1-6.2 3.3-8.5Z" />
  </svg>
)

export const XLogo =({ className = 'h-4 w-4' }: IconProps) => (
  <svg viewBox="0 0 20 20" className={className} aria-hidden="true" fill="currentColor">
    <path fillRule="evenodd" d="M20 20 12.179 8.344l.013.01L19.244 0h-2.357l-5.744 6.8L6.58 0H.4l7.302 10.883L0 20h2.357l6.386-7.566L13.82 20H20ZM5.647 1.818 16.62 18.182h-1.867L3.77 1.818h1.876Z" />
  </svg>
)

/* ---------- Primitives ---------- */

type Variant = 'primary' | 'secondary' | 'dark' | 'ghost'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-gradient text-white shadow-[0_8px_30px_-8px_rgb(245_145_34/0.6)] hover:brightness-105',
  secondary: 'border border-line bg-surface-hover text-ink backdrop-blur hover:bg-ink/10',
  dark: 'bg-ink text-bg hover:bg-ink/85',
  ghost: 'text-muted hover:text-ink',
}

export function Button({
  variant = 'primary',
  size = 'md',
  href = '#',
  className,
  children,
}: {
  variant?: Variant
  size?: 'sm' | 'md' | 'lg'
  href?: string
  className?: string
  children: ReactNode
}) {
  const sizes = { sm: 'h-9 px-4 text-sm', md: 'h-11 px-6 text-sm', lg: 'h-13 px-7 text-base' }
  const Tag = href.startsWith('/') ? Link : 'a'
  return (
    <Tag
      to={href}
      href={href}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-bold whitespace-nowrap transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        VARIANTS[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </Tag>
  )
}

export function Pill({ children, dot }: { children: ReactNode; dot?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs leading-none font-medium uppercase backdrop-blur">
      {dot && <span className="live-dot inline-block h-2 w-2 rounded-full bg-brand" />}
      {children}
    </span>
  )
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('font-mono text-[11px] font-medium tracking-[0.14em] text-brand uppercase', className)}>{children}</p>
}

export function Glow({ className }: { className: string }) {
  return <div aria-hidden className={cx('glow pointer-events-none absolute -z-10 rounded-full', className)} />
}

/** Adds `is-visible` once the element scrolls into view. */
export function useReveal<T extends HTMLElement>(threshold = 0.15) {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return [ref, visible] as const
}

export function Reveal({
  as: Tag = 'div',
  className,
  base = 'reveal',
  children,
}: {
  as?: 'div' | 'section' | 'ul'
  className?: string
  base?: 'reveal' | 'reveal-stagger' | 'tilt-in'
  children: ReactNode
}) {
  const [ref, visible] = useReveal<HTMLDivElement>()
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} className={cx(base, visible && 'is-visible', className)}>
      {children}
    </Tag>
  )
}

/** Counts up to a formatted value like "$737K+" or "11" when it enters the viewport. */
export function CountUp({ value }: { value: string }) {
  const [ref, visible] = useReveal<HTMLSpanElement>(0.4)
  const match = value.match(/^(\D*)([\d.,]+)(.*)$/)
  const target = match ? parseFloat(match[2].replace(/,/g, '')) : 0
  const decimals = match && match[2].includes('.') ? match[2].split('.')[1].length : 0
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!visible || !match) return
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min((t - t0) / 1600, 1)
      setN(target * (1 - Math.pow(1 - p, 4)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, target])
  if (!match) return <span>{value}</span>
  return (
    <span ref={ref}>
      {match[1]}
      {n.toFixed(decimals)}
      {match[3]}
    </span>
  )
}
