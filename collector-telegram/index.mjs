#!/usr/bin/env node
/**
 * Spark · Telegram collector (MTProto, read-only).
 *
 * - Reads ONLY the groups/channels listed in whitelist.json (by numeric chat id).
 *   DMs and every other conversation are ignored and nothing from them is stored or sent.
 * - Read-only in code: every method that could send, react, join or leave is disabled below.
 * - The session (full access to the account) stays in ./session.txt on this machine.
 *   Never commit it, never upload it anywhere.
 *
 * Usage:
 *   node index.mjs --list     list your groups and their ids (printed locally, nothing is sent)
 *   node index.mjs            backfill the last messages, then listen in real time
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import readline from 'node:readline/promises'
import { TelegramClient } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { NewMessage } from 'telegram/events/index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SESSION_FILE = path.join(here, 'session.txt')
const WHITELIST_FILE = path.join(here, 'whitelist.json')

const env = (k, required = true) => {
  const v = process.env[k]
  if (required && !v) {
    console.error(`Missing ${k} (see README.md)`)
    process.exit(1)
  }
  return v
}
const API_ID = Number(env('TELEGRAM_API_ID'))
const API_HASH = env('TELEGRAM_API_HASH')
const LIST_ONLY = process.argv.includes('--list')
const INGEST_URL = LIST_ONLY ? null : env('SPARK_INGEST_URL')
const INGEST_TOKEN = LIST_ONLY ? null : env('SPARK_INGEST_TOKEN')
const BACKFILL = Number(process.env.BACKFILL ?? 100)

const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const ask = (q) => rl.question(q)

const client = new TelegramClient(new StringSession(fs.existsSync(SESSION_FILE) ? fs.readFileSync(SESSION_FILE, 'utf8').trim() : ''), API_ID, API_HASH, {
  connectionRetries: 10,
  autoReconnect: true,
})

// Read-only guard: anything that writes to Telegram throws instead
for (const m of ['sendMessage', 'sendFile', 'editMessage', 'deleteMessages', 'forwardMessages', 'pinMessage', 'unpinMessage', 'markAsRead', 'sendReaction', 'joinChannel', 'leaveChannel']) {
  client[m] = () => {
    throw new Error(`read-only collector: ${m} is disabled`)
  }
}

await client.start({
  phoneNumber: () => ask('Phone number (international format): '),
  password: () => ask('2FA password (if any): '),
  phoneCode: () => ask('Code received in Telegram: '),
  onError: (e) => console.error(e),
})
fs.writeFileSync(SESSION_FILE, client.session.save(), { mode: 0o600 })
rl.close()

if (LIST_ONLY) {
  for await (const d of client.iterDialogs({})) {
    if (d.isGroup || d.isChannel) console.log(`${String(d.id).padEnd(16)} ${d.isChannel && !d.isGroup ? 'channel' : 'group  '}  ${d.title}`)
  }
  console.log('\nCopy the ids of the project groups into whitelist.json, e.g. { "-1001234567890": "credible" }')
  process.exit(0)
}

if (!fs.existsSync(WHITELIST_FILE)) {
  console.error('whitelist.json is missing. Run `node index.mjs --list` first.')
  process.exit(1)
}
const whitelist = JSON.parse(fs.readFileSync(WHITELIST_FILE, 'utf8')) // { "<chat id>": "<project slug>" }
const allowed = new Set(Object.keys(whitelist))
if (!allowed.size) {
  console.error('whitelist.json is empty.')
  process.exit(1)
}

/* ---------- Forward to Spark ---------- */

let queue = []
async function flush() {
  if (!queue.length) return
  const batch = queue.splice(0, 200)
  try {
    const res = await fetch(INGEST_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${INGEST_TOKEN}` },
      body: JSON.stringify({ messages: batch }),
    })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(out)}`)
    console.log(`→ Spark: ${out.inserted ?? 0} new, ${out.ignored ?? 0} ignored`)
  } catch (e) {
    console.error('ingest failed, will retry:', e.message)
    queue.unshift(...batch)
  }
}
setInterval(flush, 15000)

async function toPayload(message, chatId) {
  if (!message?.message) return null
  const sender = await message.getSender().catch(() => null)
  const username = sender?.username ?? null
  const chat = await message.getChat().catch(() => null)
  const internal = String(chatId).replace(/^-100/, '')
  const link = chat?.username ? `https://t.me/${chat.username}/${message.id}` : `https://t.me/c/${internal}/${message.id}`
  return { chatId: String(chatId), messageId: message.id, author: username, text: message.message, date: new Date(message.date * 1000).toISOString(), link }
}

/* ---------- Backfill, then real time ---------- */

for (const id of allowed) {
  try {
    const messages = await client.getMessages(id, { limit: BACKFILL })
    for (const m of messages) {
      const p = await toPayload(m, id)
      if (p) queue.push(p)
    }
    console.log(`backfill ${whitelist[id]}: ${messages.length} messages`)
  } catch (e) {
    console.error(`backfill ${id} failed:`, e.message)
  }
}
await flush()

client.addEventHandler(
  async (event) => {
    const chatId = String(event.message.chatId)
    if (!allowed.has(chatId)) return // double check: never forward anything outside the whitelist
    const p = await toPayload(event.message, chatId)
    if (p) queue.push(p)
  },
  new NewMessage({ chats: [...allowed].map((id) => BigInt(id)) }),
)
console.log(`Listening to ${allowed.size} chats (read-only). Ctrl+C to stop.`)
process.on('SIGINT', async () => {
  await flush()
  process.exit(0)
})
