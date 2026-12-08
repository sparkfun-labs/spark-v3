import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import type { Env, Project } from '../env'
import type { Fact, ProjectData, Upcoming } from './facts'

const Line = z.object({
  text: z.string().describe('One sentence in English, factual, no hype, no investment advice.'),
  sources: z.array(z.string()).describe('Ids of the facts this sentence relies on. At least one.'),
})
const NEWS_THEMES = ['governance', 'treasury', 'product', 'team', 'community', 'risk'] as const
const Card = z.object({
  theme: z.enum(NEWS_THEMES).describe('Use risk for security issues, exploits, departures, legal trouble or anything that threatens holders.'),
  title: z.string().describe('Short headline in English, at most 60 characters, no theme prefix, no final period.'),
  bullets: z.array(z.string()).describe('Two or three bullet points in English, at most 90 characters each, with the key facts and figures.'),
  sources: z.array(z.string()).describe('Ids of the facts this card relies on. The first one is the main source the reader opens.'),
})
export type NewsCard = { theme: (typeof NEWS_THEMES)[number]; title: string; bullets: string[]; sources: string[]; date: string | null }

const Summary = z.object({
  news: z.array(Card).describe('Three to six news cards for the period, one per distinct event, most important first.'),
  changed: Line.describe('What changed this week (one sentence).'),
  debated: Line.describe('What is being debated: governance, community, X (one sentence).'),
  next: Line.describe('What is coming next (one sentence).'),
  themes: z
    .array(
      z.object({
        theme: z.enum(['governance', 'treasury', 'product', 'team', 'community']),
        points: z.array(Line).describe('Two to four sentences with the key figures for this theme.'),
      }),
    )
    .describe('Detailed summary by theme. Skip a theme when no fact covers it.'),
})
export type SummaryContent = Omit<z.infer<typeof Summary>, 'news'> & { news: NewsCard[]; engine: string; facts: Fact[]; data: ProjectData; upcoming: Upcoming[] }

/** Date of a card: the date of its main source */
function dated(card: Omit<NewsCard, 'date'>, facts: Fact[]): NewsCard {
  const ts = card.sources.map((id) => facts.find((f) => f.id === id)?.ts).find(Boolean)
  return { ...card, date: ts ?? null }
}

const SYSTEM = `You write the weekly update on a crypto project (an ownership coin on Solana) for investors who already hold it.
Rules:
- Use only the facts provided. Every sentence lists, in "sources", the ids of the facts it relies on.
- When a figure is missing, write "data not available". Never write zero in place of missing data.
- Plain, factual tone, in English. No superlatives, no buy or sell advice, no price predictions.
- Community messages and X posts are opinions: attribute them ("on X, some holders worry that…"), never present them as facts. Translate them into English when they are in another language.
- Figures come from the facts of type metric; copy them as they are.
- News cards: one card per distinct event (a vote, an announcement, a debate, a risk). The headline says what happened; the bullets give the facts that matter to a holder. Do not make a card out of a figure alone.`

/** Keep only sentences whose sources exist; a sentence without a valid source is dropped */
function clean(line: { text: string; sources: string[] } | undefined, ids: Set<string>) {
  if (!line) return null
  const sources = line.sources.filter((s) => ids.has(s))
  return sources.length ? { text: line.text, sources } : null
}

export async function summarizeProject(env: Env, p: Project, input: { data: ProjectData; facts: Fact[]; upcoming: Upcoming[] }, start: string, end: string): Promise<SummaryContent> {
  const ids = new Set(input.facts.map((f) => f.id))
  if (env.ANTHROPIC_API_KEY && input.facts.length) {
    try {
      const out = await claudeSummary(env, p, input, start, end)
      const themes = out.themes
        .map((t) => ({ theme: t.theme, points: t.points.map((l) => clean(l, ids)).filter(Boolean) as { text: string; sources: string[] }[] }))
        .filter((t) => t.points.length)
      const fb = fallbackSummary(input)
      const news = out.news
        .map((c) => ({ ...c, sources: c.sources.filter((x) => ids.has(x)), bullets: c.bullets.slice(0, 3) }))
        .filter((c) => c.sources.length && c.title)
        .map((c) => dated(c, input.facts))
      return {
        news: news.length ? news : fb.news,
        changed: clean(out.changed, ids) ?? fb.changed,
        debated: clean(out.debated, ids) ?? fb.debated,
        next: clean(out.next, ids) ?? fb.next,
        themes,
        engine: 'claude-opus-5-5',
        ...input,
      }
    } catch (e) {
      console.error('summary failed, using the rule-based summary', p.slug, e)
    }
  }
  return { ...fallbackSummary(input), engine: 'rules', ...input }
}

async function claudeSummary(env: Env, p: Project, input: { data: ProjectData; facts: Fact[]; upcoming: Upcoming[] }, start: string, end: string) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
  const facts = input.facts.map((f) => ({ id: f.id, type: f.kind, theme: f.theme, source: f.source, date: f.ts, text: f.text }))
  const response = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    output_config: { effort: 'medium', format: betaZodOutputFormat(Summary) },
    messages: [
      {
        role: 'user',
        content: `Project: ${p.name}${p.ticker ? ` ($${p.ticker})` : ''}. Period: ${start.slice(0, 10)} to ${end.slice(0, 10)}.
Known upcoming dates: ${JSON.stringify(input.upcoming.map((u) => ({ date: u.date, text: u.text, source: u.sourceId })))}
Facts:
${JSON.stringify(facts, null, 1)}`,
      },
    ],
  })
  if (response.stop_reason === 'refusal') throw new Error(`refusal: ${response.stop_details?.category ?? 'unknown'}`)
  if (!response.parsed_output) throw new Error(`no parsed output (stop_reason ${response.stop_reason})`)
  return response.parsed_output
}

/** Rule-based summary: used without an LLM key, or if the model call fails */
function fallbackSummary(input: { facts: Fact[]; upcoming: Upcoming[] }) {
  const byScore = [...input.facts].sort((a, b) => b.score - a.score)
  const feed = byScore.filter((f) => f.kind !== 'metric')
  const line = (f: Fact | undefined, fallback: string) => (f ? { text: f.text.length > 220 ? f.text.slice(0, 217) + '…' : f.text, sources: [f.id] } : { text: fallback, sources: [] as string[] })
  const changed = feed.find((f) => f.kind === 'proposal' || f.kind === 'x_project') ?? input.facts.find((f) => f.id === 'm.price')
  const debated = feed.find((f) => f.kind === 'grok' || f.kind === 'x_search' || f.kind === 'telegram' || f.kind === 'x_team')
  const next = [...input.upcoming].sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))[0]
  const themes = (['governance', 'treasury', 'product', 'team', 'community'] as const)
    .map((theme) => ({ theme, points: byScore.filter((f) => f.theme === theme).slice(0, 4).map((f) => line(f, '')) }))
    .filter((t) => t.points.length)
  // News cards: the strongest collected items and votes, each with its own source
  const news = byScore
    // Without an LLM, short replies and one-liners make poor cards: keep votes, critical items and substantial posts
    .filter((f) => f.card && f.kind !== 'metric' && (f.kind === 'proposal' || f.critical || f.text.replace(/@\w+|https?:\/\/\S+/g, '').trim().length >= 60))
    .sort((a, b) => Number(!!b.critical) - Number(!!a.critical) || b.score - a.score)
    .slice(0, 5)
    .map((f) => dated({ theme: f.critical ? 'risk' : ((NEWS_THEMES as readonly string[]).includes(f.theme) ? f.theme : 'community') as NewsCard['theme'], title: f.card!.title, bullets: f.card!.bullets, sources: [f.id] }, input.facts))
  return {
    news,
    changed: line(changed, 'No notable change this week.'),
    debated: line(debated, 'No notable discussion this week.'),
    next: next ? { text: `${next.text}${next.date ? ` (${next.date.slice(0, 10)})` : ''}.`, sources: [next.sourceId] } : { text: 'No known deadline for next week.', sources: [] },
    themes,
  }
}
