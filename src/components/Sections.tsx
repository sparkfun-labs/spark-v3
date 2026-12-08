import { IDEAS, PARTNERS, TRACK_RECORD, usd, type Idea } from '../data'
import { Android, Apple, ArrowRight, Button, CountUp, Eyebrow, Glow, Reveal, XLogo } from './ui'

/* ---------- Track record ---------- */

function IdeaTile({ idea }: { idea: Idea }) {
  const x = idea.raised / idea.goal
  return (
    <div className="w-[300px] shrink-0 rounded-2xl border border-line bg-card p-4 shadow-card">
      <div className="flex items-center gap-3">
        <img src={idea.image} alt="" className="h-11 w-11 rounded-xl bg-art object-cover" />
        <div className="min-w-0">
          <p className="truncate font-bold">{idea.name}</p>
          <p className="font-mono text-[11px] text-muted">
            ${idea.ticker} · {idea.category}
          </p>
        </div>
        <span className="ml-auto rounded-full bg-brand/12 px-2 py-0.5 font-mono text-[11px] text-brand">{x.toFixed(1)}x</span>
      </div>
      <p className="mt-3 line-clamp-1 text-sm text-muted">{idea.tagline}</p>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-hover">
        <div className="bg-brand-gradient h-full w-full" />
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-muted">
        <span>{usd(idea.raised)} committed</span>
        <span>{idea.funders} investors</span>
      </div>
    </div>
  )
}

export function TrackRecord() {
  return (
    <section className="relative isolate pt-28 md:pt-40">
      <Glow className="top-20 left-[10%] h-[380px] w-[380px]" />
      <Glow className="top-40 right-[5%] h-[420px] w-[420px]" />
      <div className="mx-auto max-w-[1000px] px-5">
        <Reveal className="text-center">
          <Eyebrow>Track record</Eyebrow>
          <h2 className="mt-3 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-bold tracking-tight">proof, not promises.</h2>
        </Reveal>
        <Reveal base="reveal-stagger" className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
          {TRACK_RECORD.map((s) => (
            <div key={s.label} className="rounded-2xl border border-line bg-surface px-4 py-7 text-center">
              <p className="text-[clamp(1.75rem,3vw,2.5rem)] leading-none font-bold tabular-nums">
                <CountUp value={s.value} />
              </p>
              <p className="mt-2 font-mono text-[11px] tracking-wider text-muted uppercase">{s.label}</p>
            </div>
          ))}
        </Reveal>
      </div>

      <div className="marquee relative mt-12 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
        <div className="marquee-track flex w-max gap-4 py-2">
          {[...IDEAS, ...IDEAS].map((idea, i) => (
            <IdeaTile key={`${idea.ticker}-${i}`} idea={idea} />
          ))}
        </div>
      </div>

      <div className="mx-auto mt-14 flex max-w-[900px] flex-wrap items-center justify-center gap-x-10 gap-y-4 px-5">
        <span className="font-mono text-[11px] tracking-wider text-muted uppercase">Built alongside</span>
        {PARTNERS.map((p) => (
          <span key={p.name} className="flex items-center gap-2.5 text-lg font-bold opacity-80 transition hover:opacity-100">
            <img src={p.logo} alt="" className="h-8 w-8 rounded-lg object-cover" />
            {p.name}
          </span>
        ))}
      </div>
    </section>
  )
}

/* ---------- How it works ---------- */

const STEPS = [
  { n: '01', title: 'Read the memo', body: 'Every raise comes with public research: the market, the builder, the terms and the runway plan.' },
  { n: '02', title: 'Back the raise', body: 'Commit USDC at the ICO price. Oversubscribed raises refund the excess, pro-rata.' },
  { n: '03', title: 'Hold & govern', body: 'Your coin is tradable once the raise closes. Trade the decision markets that steer the treasury.' },
]

export function HowItWorks() {
  return (
    <section className="mx-auto max-w-[1200px] px-5 pt-28 md:pt-40">
      <Reveal className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
        <div>
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-3 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-bold tracking-tight">
            three steps.
            <br />
            <span className="text-muted">zero noise.</span>
          </h2>
        </div>
        <Button variant="secondary">
          Read the full guide <ArrowRight />
        </Button>
      </Reveal>
      <Reveal base="reveal-stagger" className="mt-10 grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <div key={s.n} className="relative overflow-hidden rounded-2xl border border-line bg-surface p-7">
            <span
              aria-hidden
              className={i === 2 ? 'text-brand-gradient text-[88px] leading-none font-black' : 'text-[88px] leading-none font-black text-ink/[0.07]'}
            >
              {s.n}
            </span>
            <h3 className="mt-6 text-2xl font-bold">{s.title}</h3>
            <p className="mt-2 text-sm text-muted">{s.body}</p>
          </div>
        ))}
      </Reveal>
    </section>
  )
}

/* ---------- Closing CTA with orbiting ideas ---------- */

const ORBIT_INNER = ['/ideas/idea-accrue.svg', '/ideas/idea-predict-v2.jpg', '/ideas/idea-mimikrew.jpg', '/ideas/idea-drawup.jpg', '/ideas/idea-lfown.png']
const ORBIT_OUTER = ['/ideas/idea-basket-2.png', '/ideas/idea-cope.png', '/ideas/builder-1.png', '/ideas/builder-2.png', '/ideas/builder-3.png', '/ideas/builder-4.png', '/ideas/idea-pwe.jpg']

function Ring({ items, size, slow }: { items: string[]; size: number; slow?: boolean }) {
  return (
    <div
      aria-hidden
      className={`orbit ${slow ? 'slow' : ''} absolute top-1/2 left-1/2 rounded-full border border-line`}
      style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }}
    >
      {items.map((src, i) => {
        const a = (i / items.length) * Math.PI * 2
        return (
          <div
            key={src}
            className="sat absolute h-12 w-12"
            style={{ left: size / 2 + Math.cos(a) * (size / 2) - 24, top: size / 2 + Math.sin(a) * (size / 2) - 24 }}
          >
            <img src={src} alt="" className="h-12 w-12 rounded-full border-2 border-bg bg-art object-cover shadow-float" />
          </div>
        )
      })}
    </div>
  )
}

export function Closing() {
  return (
    <section className="relative isolate mt-28 overflow-hidden px-5 py-40 md:mt-40 md:py-56">
      <Glow className="top-1/2 left-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute inset-0 -z-10 opacity-70 [mask-image:radial-gradient(circle,#000_30%,transparent_72%)]">
        <Ring items={ORBIT_INNER} size={560} />
        <Ring items={ORBIT_OUTER} size={900} slow />
      </div>
      <Reveal className="mx-auto max-w-xl text-center">
        <h2 className="text-[clamp(2.6rem,6vw,4.5rem)] leading-[0.98] font-bold tracking-tight">
          an investing app
          <br />
          <span className="text-brand-gradient">for the long run.</span>
        </h2>
        <p className="mt-5 text-muted md:text-lg">Join the investors backing ideas on Spark — before everyone else hears about them.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button size="lg" href="/discover">
            Start investing <ArrowRight />
          </Button>
          <Button size="lg" variant="secondary" href="/discover?f=ownership">
            Explore ownership coins
          </Button>
        </div>
      </Reveal>
    </section>
  )
}

/* ---------- Footer ---------- */

const COLUMNS: [string, string[]][] = [
  ['Product', ['Invest', 'Portfolio', 'Decision markets', 'Research']],
  ['Ideas', ['Live raises', 'Upcoming', 'Season 1 record', 'Pitch an idea']],
  ['Learn', ['How it works', 'Ownership coins', 'Futarchy', 'FAQ']],
  ['Company', ['About', 'Partners', 'Brand', 'Contact']],
  ['Legal', ['Terms', 'Privacy', 'Risk disclosure']],
]

function StoreBadge({ icon, small, big }: { icon: React.ReactNode; small: string; big: string }) {
  return (
    <a href="#" className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2 transition hover:bg-surface-hover">
      {icon}
      <span className="flex flex-col leading-none">
        <span className="text-[9px] text-muted uppercase">{small}</span>
        <span className="mt-0.5 text-sm font-bold">{big}</span>
      </span>
    </a>
  )
}

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-16 lg:grid-cols-[1.3fr_2fr]">
        <div>
          <img src="/spark-logo.png" alt="Spark" className="h-7 w-auto" />
          <p className="mt-4 text-muted">where investors back what’s next.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <StoreBadge icon={<Apple />} small="Coming soon on" big="iOS" />
            <StoreBadge icon={<Android />} small="Coming soon on" big="Android" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:grid-cols-5">
          {COLUMNS.map(([title, links]) => (
            <div key={title}>
              <p className="font-mono text-[11px] tracking-wider text-muted uppercase">{title}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {links.map((l) => (
                  <li key={l}>
                    <a href="#" className="text-sm transition hover:text-brand">
                      {l}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto max-w-[1200px] px-5">
        <p className="border-t border-line py-6 text-xs leading-relaxed text-muted">
          Investing in early-stage tokens is risky: you can lose part or all of what you invest. Treasury protection limits but does not remove this
          risk. Nothing on this site is financial advice.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-6 text-sm text-muted">
          <span>© 2026 Spark</span>
          <div className="flex items-center gap-5">
            <a href="https://x.com" aria-label="X" className="transition hover:text-ink">
              <XLogo />
            </a>
            <a href="#" className="transition hover:text-ink">
              Telegram
            </a>
            <a href="#" className="transition hover:text-ink">
              Docs
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
