import type { Env, Project } from '../env'
import { isoWeek, json, now, projects } from '../lib'
import { gatherFacts, type Upcoming } from './facts'
import { summarizeProject, type SummaryContent } from './summarize'

export const periodFor = (endDate = new Date()) => {
  const end = endDate.toISOString()
  const start = new Date(endDate.getTime() - 7 * 86400000).toISOString()
  return { start, end, week: isoWeek(endDate) }
}

export async function summarize(env: Env, p: Project, start: string, end: string) {
  const input = await gatherFacts(env, p, start, end)
  const content = await summarizeProject(env, p, input, start, end)
  await env.DB.prepare('INSERT INTO summaries (slug, period_start, period_end, engine, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(p.slug, start, end, content.engine, JSON.stringify(content), now())
    .run()
  return content
}

/** Assembles the report from this week's project summaries. It stays a draft until an admin approves it. */
export async function assembleReport(env: Env, start: string, end: string, week: string) {
  const blocks: Record<string, SummaryContent> = {}
  for (const p of await projects(env, 'enabled')) {
    const row = await env.DB.prepare('SELECT content FROM summaries WHERE slug = ? AND period_end >= ? ORDER BY created_at DESC LIMIT 1')
      .bind(p.slug, start)
      .first<{ content: string }>()
    if (row) blocks[p.slug] = json<SummaryContent>(row.content, null as any)
  }
  const engines = new Set(Object.values(blocks).map((b) => b.engine))
  const content = { week, start, end, generatedAt: now(), projects: blocks }
  const res = await env.DB.prepare('INSERT INTO reports (week, period_start, period_end, status, engine, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(week, start, end, 'draft', [...engines].join('+') || 'rules', JSON.stringify(content), now())
    .run()
  return res.meta.last_row_id
}

export type ReportContent = { week: string; start: string; end: string; generatedAt: string; projects: Record<string, SummaryContent> }

/**
 * The view a given investor gets: only the projects they follow, with the
 * one-line headline and the "next week" list computed for that selection.
 */
export function personalise(content: ReportContent, follows: string[] | null) {
  const slugs = Object.keys(content.projects).filter((s) => !follows || follows.includes(s))
  const blocks = slugs.map((s) => content.projects[s])

  // 1. One line: what moved most in the portfolio
  let headline: { text: string; sources: string[]; slug: string } | null = null
  const ranked = blocks
    .filter((b) => b.data.priceChange7d != null)
    .sort((a, b) => Math.abs(b.data.priceChange7d!) - Math.abs(a.data.priceChange7d!))
  const governance = blocks.find((b) => b.facts.some((f) => f.kind === 'proposal'))
  if (ranked[0]) {
    const b = ranked[0]
    const v = b.data.priceChange7d!
    headline = { slug: b.data.slug, sources: ['m.price', ...b.changed.sources], text: `${b.data.ticker ? '$' + b.data.ticker : b.data.name} moved the most: ${v > 0 ? '+' : ''}${v.toFixed(1)}% over 7 days. ${b.changed.text}` }
  } else if (governance) {
    headline = { slug: governance.data.slug, sources: governance.changed.sources, text: governance.changed.text }
  }

  // 4. What to watch next week
  const horizon = Date.parse(content.end) + 10 * 86400000
  const watch: (Upcoming & { name: string })[] = blocks
    .flatMap((b) => b.upcoming.map((u) => ({ ...u, name: b.data.ticker ? '$' + b.data.ticker : b.data.name })))
    .filter((u) => !u.date || (Date.parse(u.date) >= Date.parse(content.end) - 86400000 && Date.parse(u.date) <= horizon))
    .sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))

  return { week: content.week, start: content.start, end: content.end, generatedAt: content.generatedAt, headline, projects: blocks, watch }
}
