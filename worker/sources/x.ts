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

async function lastTweets(env: Env, budget: Budget, handle: string, includeReplies: boolean) {
  const r = await getJson<{ data?: { tweets?: Tweet[] } }>(
    budget,
    `${BASE}/twitter/user/last_tweets?userName=${encodeURIComponent(handle)}&includeReplies=${includeReplies}`,
    { headers: { 'X-API-Key': env.TWITTERAPI_KEY! } },
  )
  return r.data?.tweets ?? []
}

/** Project account (with its replies) and the team members listed by hand */
export async function collectAccounts(env: Env, budget: Budget, p: Project) {
  if (!env.TWITTERAPI_KEY) return
  const items: Item[] = []
  if (p.x_handle) items.push(...(await lastTweets(env, budget, p.x_handle, true)).map((t) => toItem(t, p.slug, 'x_project')))
  for (const handle of json<string[]>(p.team_x, [])) {
    items.push(...(await lastTweets(env, budget, handle.replace(/^@/, ''), false)).map((t) => toItem(t, p.slug, 'x_team')))
  }
  await insertItems(env, items)
}

/**
 * What the rest of X says. The query requires the project's own terms, not just
 * a cashtag: $CRED is also a Nasdaq ticker, so a bare cashtag search is mostly noise.
 */
export async function collectSearch(env: Env, budget: Budget, p: Project) {
  if (!env.TWITTERAPI_KEY) return
  const terms = json<string[]>(p.search_terms, []).filter((t) => !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t))
  const parts = [...terms.map((t) => (t.includes(' ') ? `"${t}"` : t))]
  if (p.x_handle) parts.push(`@${p.x_handle}`)
  if (!parts.length) return
  const exclude = [p.x_handle, ...json<string[]>(p.team_x, [])].filter(Boolean).map((h) => `-from:${h!.replace(/^@/, '')}`)
  const query = `(${parts.join(' OR ')}) ${exclude.join(' ')} -filter:retweets`
  const r = await getJson<{ tweets?: Tweet[] }>(budget, `${BASE}/twitter/tweet/advanced_search?queryType=Latest&query=${encodeURIComponent(query)}`, {
    headers: { 'X-API-Key': env.TWITTERAPI_KEY },
  })
  await insertItems(env, (r.tweets ?? []).map((t) => toItem(t, p.slug, 'x_search')))
}
