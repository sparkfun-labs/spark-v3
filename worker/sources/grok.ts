import type { Env, Project } from '../env'
import { Budget, day, getJson, insertItems } from '../lib'

/**
 * Weekly read of what X is discussing about a project, through xAI's X Search tool.
 * Stored as one "sentiment" item per project per run; it feeds the weekly summaries like any other source.
 */
export async function collectSentiment(env: Env, budget: Budget, p: Project) {
  if (!env.XAI_API_KEY) return
  const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
  const prompt = `On X, over the last 7 days, what are people discussing about ${p.name}${p.ticker ? ` ($${p.ticker})` : ''}${p.x_handle ? ` (@${p.x_handle})` : ''}, a Solana ownership coin?
Ignore price-only shilling and giveaways. Answer in JSON only, no prose:
{"sentiment":"positive|neutral|negative|mixed","topics":[{"topic":"...","detail":"one sentence","posts":["https://x.com/..."]}],"concerns":["..."],"summary":"two sentences max"}`

  const r = await getJson<any>(budget, 'https://api.x.ai/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.XAI_API_KEY}` },
    body: JSON.stringify({ model: 'grok-4.7', input: [{ role: 'user', content: prompt }], tools: [{ type: 'x_search', from_date: since }] }),
  })
  const text: string =
    r.output_text ??
    (r.output ?? [])
      .flatMap((o: any) => o.content ?? [])
      .filter((c: any) => c.type === 'output_text')
      .map((c: any) => c.text)
      .join('\n')
  const raw = text.match(/\{[\s\S]*\}/)?.[0]
  if (!raw) return
  let parsed: any
  try {
    parsed = JSON.parse(raw)
  } catch {
    return
  }
  await insertItems(env, [
    {
      id: `grok:${p.slug}:${day()}`,
      slug: p.slug,
      source: 'grok',
      kind: 'sentiment',
      author: 'Grok · X Search',
      url: parsed.topics?.[0]?.posts?.[0] ?? null,
      text: parsed.summary ?? '',
      ts: new Date().toISOString(),
      meta: parsed,
    },
  ])
}
