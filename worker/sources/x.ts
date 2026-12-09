import type { Env, Item, Project } from '../env'
import { Budget, getJson, insertItems, json } from '../lib'

const BASE = 'https://api.twitterapi.io'

type Tweet = {
  id: string
  url: string
  text: string
  createdAt: string
  isReply?: boolean
  likeCount?: number
  retweetCount?: number
  replyCount?: number
  viewCount?: number
  quoteCount?: number
  lang?: string
  author?: { userName?: string; name?: string; followers?: number; isBlueVerified?: boolean; profilePicture?: string }
  retweeted_tweet?: unknown
}

function toItem(t: Tweet, slug: string, source: Item['source']): Item {
  return {
    id: `x:${t.id}`,
    slug,
    source,
    kind: t.isReply ? 'reply' : t.retweeted_tweet ? 'retweet' : 'tweet',
    author: t.author?.userName ?? null,
    url: t.url,
    text: t.text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
    ts: new Date(t.createdAt).toISOString(),
    meta: {
      likes: t.likeCount ?? 0,
      retweets: t.retweetCount ?? 0,
      replies: t.replyCount ?? 0,
      quotes: t.quoteCount ?? 0,
      views: t.viewCount ?? 0,
      followers: t.author?.followers ?? 0,
      lang: t.lang,
      name: t.author?.name ?? null,
      avatar: t.author?.profilePicture ?? null,
    },
  }
}

const MAX_PAGES = 5 // 20 tweets a page: at most 100 new tweets per account or search per run
const FIRST_RUN_DAYS = 30 // how far back an account with no history goes
const SEARCH_FIRST_DAYS = 7

type Page = { tweets: Tweet[]; next: string | null }

/** Tweets already stored, so a run stops as soon as it reaches what it already has */
async function knownIds(env: Env, tweets: Tweet[]) {
  if (!tweets.length) return new Set<string>()
  const ids = tweets.map((t) => `x:${t.id}`)
  const { results } = await env.DB.prepare(`SELECT id FROM items WHERE id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<{ id: string }>()
  return new Set(results.map((r) => r.id))
}

/**
 * Walks pages newest first and stores each page as it goes. Stops on the first page
 * whose oldest tweet is already stored or older than the cutoff (a pinned old tweet
 * at the top of a page does not stop it), when there is no next page, or after MAX_PAGES.
 */
async function walk(env: Env, fetchPage: (cursor: string) => Promise<Page>, toItems: (t: Tweet[]) => Item[], cutoff: number) {
  let cursor = ''
  let stored = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    const { tweets, next } = await fetchPage(cursor)
    if (!tweets.length) break
    const known = await knownIds(env, tweets)
    const fresh = tweets.filter((t) => !known.has(`x:${t.id}`) && Date.parse(t.createdAt) >= cutoff)
    stored += await insertItems(env, toItems(fresh))
    const oldest = tweets[tweets.length - 1]
    if (known.has(`x:${oldest.id}`) || Date.parse(oldest.createdAt) < cutoff || !next) break
    cursor = next
  }
  return stored
}

async function timeline(env: Env, budget: Budget, handle: string, includeReplies: boolean, cursor: string): Promise<Page> {
  const r = await getJson<{ data?: { tweets?: Tweet[] }; has_next_page?: boolean; next_cursor?: string }>(
    budget,
    `${BASE}/twitter/user/last_tweets?userName=${encodeURIComponent(handle)}&includeReplies=${includeReplies}&cursor=${encodeURIComponent(cursor)}`,
    { headers: { 'X-API-Key': env.TWITTERAPI_KEY! } },
  )
  return { tweets: r.data?.tweets ?? [], next: r.has_next_page && r.next_cursor ? r.next_cursor : null }
}

/**
 * Every tweet of the project account (with its replies) and of the team members
 * listed in the admin, back to the last tweet already stored.
 */
export async function collectAccounts(env: Env, budget: Budget, p: Project) {
  if (!env.TWITTERAPI_KEY) return
  const cutoff = Date.now() - FIRST_RUN_DAYS * 86400000
  if (p.x_handle) {
    const h = p.x_handle
    await walk(env, (c) => timeline(env, budget, h, true, c), (ts) => ts.map((t) => toItem(t, p.slug, 'x_project')), cutoff)
  }
  for (const raw of json<string[]>(p.team_x, [])) {
    const h = raw.replace(/^@/, '')
    await walk(env, (c) => timeline(env, budget, h, false, c), (ts) => ts.map((t) => toItem(t, p.slug, 'x_team')), cutoff)
  }
}

/**
 * What the rest of X says about the project: every post since the last one stored.
 * The query requires the project's own terms, not just a cashtag: $CRED is also a
 * Nasdaq ticker, so a bare cashtag search is mostly noise. Noise is then dropped by
 * our own rules (process/clean.ts) before anything reaches the summaries.
 */
export async function collectSearch(env: Env, budget: Budget, p: Project) {
  if (!env.TWITTERAPI_KEY) return
  const terms = json<string[]>(p.search_terms, []).filter((t) => !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t))
  const parts = [...terms.map((t) => (t.includes(' ') ? `"${t}"` : t))]
  if (p.x_handle) parts.push(`@${p.x_handle}`)
  if (!parts.length) return
  const last = await env.DB.prepare(`SELECT MAX(ts) AS ts FROM items WHERE slug = ? AND source = 'x_search'`).bind(p.slug).first<{ ts: string | null }>()
  const cutoff = Math.max(last?.ts ? Date.parse(last.ts) - 3600000 : 0, Date.now() - SEARCH_FIRST_DAYS * 86400000)
  const exclude = [p.x_handle, ...json<string[]>(p.team_x, [])].filter(Boolean).map((h) => `-from:${h!.replace(/^@/, '')}`)
  const query = `since_time:${Math.floor(cutoff / 1000)} -filter:retweets (${parts.join(' OR ')}) ${exclude.join(' ')}`.slice(0, 512)
  await walk(
    env,
    async (cursor) => {
      const r = await getJson<{ tweets?: Tweet[]; has_next_page?: boolean; next_cursor?: string }>(
        budget,
        `${BASE}/twitter/tweet/advanced_search?queryType=Latest&query=${encodeURIComponent(query)}&cursor=${encodeURIComponent(cursor)}`,
        { headers: { 'X-API-Key': env.TWITTERAPI_KEY! } },
      )
      return { tweets: r.tweets ?? [], next: r.has_next_page && r.next_cursor ? r.next_cursor : null }
    },
    (ts) => ts.map((t) => toItem(t, p.slug, 'x_search')),
    cutoff,
  )
}
