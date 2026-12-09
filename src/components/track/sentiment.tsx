import { cx } from '../ui'
import { shortDate } from '../../lib/track'

export type Sentiment = {
  ts: string
  sentiment: 'positive' | 'neutral' | 'negative' | 'mixed'
  summary: string
  topics: { topic: string; detail: string | null; posts: string[] }[]
  concerns: string[]
}

// Same badge tones as the news tags
const TONE: Record<Sentiment['sentiment'], string> = {
  positive: 'bg-success/10 text-success',
  negative: 'bg-error/10 text-error',
  mixed: 'bg-brand/10 text-brand-dark',
  neutral: 'bg-surface-hover text-ink',
}

const handleOf = (url: string) => url.match(/(?:x|twitter)\.com\/(\w+)\/status/)?.[1] ?? 'post'

/** Grok's weekly read of what X says about a coin */
export function XSentiment({ s }: { s: Sentiment }) {
  return (
    <article className="rounded-2xl border border-line bg-card p-5 shadow-card md:p-7">
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={cx('inline-flex items-center rounded-full border border-line px-2 py-1 text-xs leading-none font-medium uppercase', TONE[s.sentiment])}
        >
          {s.sentiment}
        </span>
        <span className="text-[13px] text-muted">Grok · X Search · {shortDate(s.ts)}</span>
      </div>
      <p className="mt-4 max-w-[760px] text-[17px] leading-relaxed font-medium md:text-lg">{s.summary}</p>

      {(s.topics.length > 0 || s.concerns.length > 0) && (
        <div className="mt-6 grid gap-6 border-t border-line pt-6 md:grid-cols-[1.6fr_1fr] md:gap-8">
          {s.topics.length > 0 && (
            <div>
              <p className="text-xs font-medium tracking-wide text-muted uppercase">What people discuss</p>
              <ul className="mt-3 space-y-4">
                {s.topics.map((t) => (
                  <li key={t.topic}>
                    <p className="text-[15px] font-bold">{t.topic}</p>
                    {t.detail && <p className="mt-1 text-[14px] leading-relaxed text-ink/85">{t.detail}</p>}
                    {t.posts.length > 0 && (
                      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                        {t.posts.map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer" className="text-[13px] font-bold text-brand hover:underline">
                            @{handleOf(u)} ↗
                          </a>
                        ))}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.concerns.length > 0 && (
            <div className="h-fit rounded-xl bg-surface p-4 md:p-5">
              <p className="text-xs font-medium tracking-wide text-muted uppercase">Concerns raised</p>
              <ul className="mt-3 space-y-2.5">
                {s.concerns.map((c) => (
                  <li key={c} className="relative pl-4 text-[14px] leading-relaxed text-ink/85">
                    <span className="absolute top-[0.6em] left-0 h-1.5 w-1.5 rounded-full bg-error" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  )
}
