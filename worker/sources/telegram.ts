import type { Env, Item, Project } from '../env'
import { Budget, insertItems } from '../lib'

const decode = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim()

/**
 * Public channels only: t.me/s/<channel> shows the latest posts without an account.
 * Groups (most project chats) need the MTProto collector in /collector-telegram.
 */
export async function collectPublicChannel(env: Env, budget: Budget, p: Project) {
  if (!p.telegram_public) return
  budget.take()
  const res = await fetch(`https://t.me/s/${p.telegram_public}`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; SparkTracker/1.0)' } })
  if (!res.ok) throw new Error(`t.me/s/${p.telegram_public} → ${res.status}`)
  const html = await res.text()
  const items: Item[] = []
  const blocks = html.split('tgme_widget_message_wrap').slice(1)
  for (const b of blocks) {
    const post = b.match(/data-post="([^"]+)"/)?.[1]
    const text = b.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1]
    const ts = b.match(/<time[^>]*datetime="([^"]+)"/)?.[1]
    if (!post || !text || !ts) continue
    items.push({
      id: `tg:${post}`,
      slug: p.slug,
      source: 'telegram',
      kind: 'message',
      author: p.telegram_public,
      url: `https://t.me/${post}`,
      text: decode(text),
      ts: new Date(ts).toISOString(),
      meta: { channel: true },
    })
  }
  await insertItems(env, items)
}

/** Messages pushed by the MTProto collector running on a machine that stays connected */
export type IngestMessage = { chatId: string; messageId: string | number; author?: string | null; text: string; date: string; link?: string | null }

export async function ingest(env: Env, messages: IngestMessage[]) {
  const map = new Map(
    (await env.DB.prepare('SELECT slug, telegram_chat_id FROM projects WHERE telegram_chat_id IS NOT NULL').all<{ slug: string; telegram_chat_id: string }>()).results.map((r) => [
      String(r.telegram_chat_id),
      r.slug,
    ]),
  )
  const items: Item[] = []
  let ignored = 0
  for (const m of messages) {
    // Server-side whitelist too: a chat that isn't a project group is dropped, never stored
    const slug = map.get(String(m.chatId))
    if (!slug || !m.text?.trim()) {
      ignored++
      continue
    }
    items.push({
      id: `tg:${m.chatId}:${m.messageId}`,
      slug,
      source: 'telegram',
      kind: 'message',
      // Group members are not public figures: keep only a short pseudonymous handle
      author: m.author ? String(m.author).slice(0, 32) : null,
      url: m.link ?? null,
      text: m.text.slice(0, 4000),
      ts: new Date(m.date).toISOString(),
      meta: { chatId: m.chatId },
    })
  }
  const inserted = await insertItems(env, items)
  return { inserted, ignored }
}
