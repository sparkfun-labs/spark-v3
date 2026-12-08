import { ArrowRight, Button, Pill, Shield, Sparkle } from './ui'

/**
 * Full-screen hero: giant lowercase wordmark over a starfield, with an orange
 * horizon rising at the bottom — the "spark" breaking over the edge.
 */
export function Hero() {
  return (
    <section className="relative isolate flex min-h-[100svh] flex-col items-center overflow-hidden px-5 pt-[132px] pb-[260px] text-center md:pt-[150px]">
      <div aria-hidden className="stars absolute inset-0 -z-20" />
      <div aria-hidden className="horizon -z-10" />
      <div aria-hidden className="flare absolute bottom-[222px] left-1/2 -z-10 hidden h-10 lg:block w-[40vw] -translate-x-1/2" />

      <div className="rise">
        <Pill dot>Built for investors, not degens</Pill>
      </div>

      <h1 className="rise mt-6 text-[clamp(5.5rem,19vw,15rem)] leading-[0.8] font-black tracking-[-0.06em] [animation-delay:80ms]">
        spark
      </h1>

      <p className="rise mt-7 text-[clamp(1.6rem,3.6vw,2.6rem)] leading-tight font-bold tracking-tight [animation-delay:160ms]">
        where investors back <span className="text-brand-gradient">what’s next.</span>
      </p>
      <p className="rise mt-4 max-w-[560px] text-pretty text-muted md:text-lg [animation-delay:220ms]">
        Bitcoin, Solana and ownership coins backed by real treasuries. No memecoins, no rugs — only assets worth holding.
      </p>

      <div className="rise mt-9 flex flex-wrap justify-center gap-3 [animation-delay:300ms]">
        <Button size="lg" href="/discover">
          Start investing <ArrowRight />
        </Button>
        <Button size="lg" variant="secondary" href="/tokens/btc">
          Buy Bitcoin
        </Button>
      </div>

      {/* Floating cards resting on the horizon */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[150px] mx-auto hidden max-w-[1160px] lg:block">
        <div className="floaty absolute bottom-10 left-0 w-[240px] rounded-2xl border border-line bg-card/70 p-4 text-left shadow-float backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <img src="/ideas/idea-accrue.svg" alt="" className="h-9 w-9 rounded-lg bg-art object-cover" />
            <div>
              <p className="text-sm font-bold">Accrue</p>
              <p className="font-mono text-[11px] text-muted">$ACCRUE · DeFi</p>
            </div>
            <span className="ml-auto rounded-full bg-success/12 px-2 py-0.5 font-mono text-[11px] text-success">4.7x</span>
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-hover">
            <div className="bg-brand-gradient h-full w-full" />
          </div>
          <p className="mt-2 font-mono text-[11px] text-muted">$46.8K committed · 34 investors</p>
        </div>

        <div className="floaty absolute right-0 bottom-24 w-[230px] rounded-2xl border border-line bg-card/70 p-4 text-left shadow-float backdrop-blur-xl [animation-delay:-2s]">
          <p className="font-mono text-[11px] tracking-wider text-muted uppercase">Decision market</p>
          <p className="mt-1 text-sm font-bold">Raise builder budget to $8K/mo</p>
          <div className="mt-3 flex gap-1.5 font-mono text-[11px]">
            <span className="flex-[0.68] rounded-md bg-success/15 px-2 py-1 text-success">Pass 68%</span>
            <span className="flex-[0.32] rounded-md bg-error/12 px-2 py-1 text-error">32%</span>
          </div>
        </div>

        <div className="floaty absolute right-[24%] bottom-[-8px] flex items-center gap-2 rounded-full border border-line bg-card/70 px-3.5 py-2 text-xs font-medium shadow-float backdrop-blur-xl [animation-delay:-4s]">
          <Shield className="h-4 w-4 text-brand" /> Treasury held by the DAO
        </div>
        <div className="floaty absolute bottom-[-4px] left-[25%] flex items-center gap-2 rounded-full border border-line bg-card/70 px-3.5 py-2 text-xs font-medium shadow-float backdrop-blur-xl [animation-delay:-3s]">
          <Sparkle className="h-3.5 w-3.5 text-brand" /> Same price for everyone
        </div>
      </div>
    </section>
  )
}
