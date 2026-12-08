import type { Env, Project } from '../env'
import { json, projects } from '../lib'

/**
 * Noise rules (first proposal, to validate with Mathis — the brief leaves "what is noise" open).
 * Every dropped item keeps its reason, so the rules can be reviewed against real data in the admin.
 */
const SPAM = [
  /\bairdrop\b/i,
  /\bgiveaway\b/i,
  /\bclaim (now|here|your)\b/i,
  /\bdm (me|us)\b/i,
  /\bpresale\b/i,
  /\b\d{2,4}x\b(?! ?(oversubscribed|oversub))/i,
  /\bwhitelist spot/i,
  /\bpump(ing)?\b.*\bnow\b/i,
  /\bsend .* (sol|usdc)\b/i,
  /\bconnect (your )?wallet\b/i,
]
const LOW_CONTENT = /^(gm|gn|wen\b.*|lfg+|soon|wagmi|bullish|ser|🚀+|🔥+|[\p{Emoji}\s!?.]+)$/iu

const THEMES: [string, RegExp][] = [
  ['governance', /\b(proposal|propos|vote|voting|futarchy|decision market|governance|gouvernance|pass market|fail market|twap|dao)\b/i],
  ['treasury', /\b(treasury|trésorerie|allowance|runway|buyback|burn|nav\b|usdc|spend|budget|liquidat|redeem|funds)\b/i],
  ['team', /\b(hire|hiring|joins?|joined|welcome .* to the team|founder|ceo|cto|co-founder|steps? down|leaving|departure|team update)\b/i],
  ['product', /\b(launch|launched|live|release|mainnet|feature|update|v\d|integration|partnership|partner|users|volume|tvl|app|beta|roadmap|ship(ped)?)\b/i],
  ['community', /\b(community|ama|space|spaces|event|holders?|contest|meetup|thread)\b/i],
]
const CRITICAL = /\b(exploit|exploited|hack(ed)?|drained|vulnerability|incident|paused|halt(ed)?|shut(ting)? down|wind(ing)? down|sunset|liquidation vote|steps? down|resign(ed|s)?|rug)\b/i

const SOURCE_WEIGHT: Record<string, number> = { resolved: 0.75, x_project: 0.6, telegram: 0.45, x_team: 0.5, grok: 0.5, x_search: 0.2 }
const THEME_WEIGHT: Record<string, number> = { governance: 0.15, treasury: 0.15, team: 0.12, product: 0.08, community: 0.02 }

function classify(text: string, source: string, meta: any, p: Project | undefined) {
  const t = text.trim()
  if (source !== 'resolved' && source !== 'grok') {
    if (/^RT @\w+/.test(t)) return { noise: 'retweet (another account’s content)' }
    if (t.replace(/https?:\/\/\S+/g, '').trim().length < 12) return { noise: 'too short' }
    if (LOW_CONTENT.test(t)) return { noise: 'no content' }
    if (SPAM.some((r) => r.test(t))) return { noise: 'spam / shill' }
    const cashtags = new Set(t.match(/\$[A-Za-z]{2,10}\b/g) ?? [])
    if (cashtags.size >= 4) return { noise: 'ticker list' }
    if (source === 'x_search' && p) {
      // Must name the project itself, not only a cashtag that other assets share
      const terms = json<string[]>(p.search_terms, []).map((s) => s.toLowerCase())
      const lower = t.toLowerCase()
      const hit = terms.some((s) => lower.includes(s)) || (p.x_handle && lower.includes('@' + p.x_handle.toLowerCase()))
      if (!hit) return { noise: 'off topic (same-name ticker)' }
      if ((meta.followers ?? 0) < 50 && (meta.likes ?? 0) === 0) return { noise: 'account with no audience' }
    }
  }
  const theme = THEMES.find(([, r]) => r.test(t))?.[0] ?? 'community'
  const engagement = Math.log10(1 + (meta.likes ?? 0) + 2 * (meta.retweets ?? 0) + 2 * (meta.quotes ?? 0) + (meta.replies ?? 0)) / 4
  const critical = CRITICAL.test(t) && (source === 'x_project' || source === 'x_team' || source === 'resolved' || source === 'telegram') ? 1 : 0
  const score = Math.min(1, (SOURCE_WEIGHT[source] ?? 0.3) + (THEME_WEIGHT[theme] ?? 0) + Math.min(0.25, engagement) + (critical ? 0.3 : 0))
  return { theme, score: Math.round(score * 100) / 100, critical }
}

export async function processItems(env: Env, limit = 400) {
  const { results } = await env.DB.prepare('SELECT id, slug, source, text, hash, meta, ts FROM items WHERE processed = 0 ORDER BY ts LIMIT ?')
    .bind(limit)
    .all<{ id: string; slug: string; source: string; text: string | null; hash: string | null; meta: string; ts: string }>()
  if (!results.length) return 0
  const bySlug = new Map((await projects(env)).map((p) => [p.slug, p]))
  const stmts: D1PreparedStatement[] = []
  const seen = new Set<string>()
  for (const r of results) {
    let out: { noise?: string; theme?: string; score?: number; critical?: number }
    const dupKey = r.hash && r.source !== 'resolved' ? `${r.slug}:${r.hash}` : null
    if (dupKey && seen.has(dupKey)) out = { noise: 'duplicate' }
    else if (dupKey) {
      const dup = await env.DB.prepare('SELECT 1 FROM items WHERE slug = ? AND hash = ? AND processed = 1 AND noise IS NULL AND id != ? AND ts > ? LIMIT 1')
        .bind(r.slug, r.hash, r.id, new Date(Date.parse(r.ts) - 14 * 86400000).toISOString())
        .first()
      out = dup ? { noise: 'duplicate' } : classify(r.text ?? '', r.source, JSON.parse(r.meta || '{}'), bySlug.get(r.slug))
    } else out = classify(r.text ?? '', r.source, JSON.parse(r.meta || '{}'), bySlug.get(r.slug))
    if (dupKey && !out.noise) seen.add(dupKey)
    stmts.push(
      env.DB.prepare('UPDATE items SET processed = 1, noise = ?, theme = ?, score = ?, critical = ? WHERE id = ?').bind(
        out.noise ?? null,
        out.theme ?? null,
        out.score ?? null,
        out.critical ?? 0,
        r.id,
      ),
    )
  }
  for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80))
  return results.length
}
