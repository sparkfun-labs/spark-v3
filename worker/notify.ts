import type { Env } from './env'
import { Budget, json, now } from './lib'
import { personalise, type ReportContent } from './ai/report'

type User = { id: string; email: string | null; telegram_chat_id: string | null; follows: string; notify_weekly: number; notify_alerts: number }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

async function sendTelegram(env: Env, budget: Budget, chatId: string, html: string) {
  if (!env.TELEGRAM_BOT_TOKEN) return false
  budget.take()
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
  })
  return res.ok
}

async function sendEmail(env: Env, budget: Budget, to: string, subject: string, html: string) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false
  budget.take()
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.RESEND_API_KEY}` },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html }),
  })
  return res.ok
}

/** Critical/important alerts go out right away to the people following the project */
export async function notifyAlerts(env: Env, budget: Budget) {
  const { results: alerts } = await env.DB.prepare('SELECT * FROM alerts WHERE notified_at IS NULL AND ts > ? ORDER BY ts LIMIT 20')
    .bind(new Date(Date.now() - 48 * 3600000).toISOString())
    .all<any>()
  if (!alerts.length) return 0
  const { results: users } = await env.DB.prepare('SELECT * FROM users WHERE notify_alerts = 1 AND (telegram_chat_id IS NOT NULL OR email IS NOT NULL)').all<User>()
  const base = env.PUBLIC_URL ?? ''
  let sent = 0
  for (const a of alerts) {
    for (const u of users.filter((u) => json<string[]>(u.follows, []).includes(a.slug))) {
      if (budget.left < 2) return sent
      const link = a.url ?? `${base}/app/p/${a.slug}`
      if (u.telegram_chat_id) {
        await sendTelegram(env, budget, u.telegram_chat_id, `${a.severity === 'critical' ? '🔴' : '🟠'} <b>${esc(a.title)}</b>\n${esc(a.body ?? '')}\n<a href="${esc(link)}">Source</a>`)
      } else if (u.email) {
        await sendEmail(env, budget, u.email, a.title, `<p><b>${esc(a.title)}</b></p><p>${esc(a.body ?? '')}</p><p><a href="${esc(link)}">Source</a></p>`)
      }
      sent++
    }
    // Marked even when nobody follows the project, so an old alert is never sent late
    await env.DB.prepare('UPDATE alerts SET notified_at = ? WHERE id = ?').bind(now(), a.id).run()
  }
  return sent
}

/** Weekly report, sent only after an admin approved the draft */
export async function sendReport(env: Env, budget: Budget, reportId: number) {
  const r = await env.DB.prepare('SELECT * FROM reports WHERE id = ?').bind(reportId).first<any>()
  if (!r || r.status !== 'approved') throw new Error('report must be approved before it is sent')
  const content = json<ReportContent>(r.content, null as any)
  const { results: users } = await env.DB.prepare('SELECT * FROM users WHERE notify_weekly = 1 AND (telegram_chat_id IS NOT NULL OR email IS NOT NULL)').all<User>()
  const base = env.PUBLIC_URL ?? ''
  let sent = 0
  for (const u of users) {
    const follows = json<string[]>(u.follows, [])
    if (!follows.length) continue
    const view = personalise(content, follows)
    if (!view.projects.length) continue
    const lines = [
      `<b>Spark · weekly report ${view.week}</b>`,
      view.headline ? esc(view.headline.text) : '',
      ...view.projects.map(
        (b) =>
          `\n<b>${esc(b.data.ticker ? '$' + b.data.ticker : b.data.name)}</b>\n• ${esc(b.changed.text)}\n• ${esc(b.debated.text)}\n• ${esc(b.next.text)}`,
      ),
      view.watch.length ? `\n<b>What to watch</b>\n${view.watch.map((w) => `• ${w.date ? w.date.slice(5, 10) + ' · ' : ''}${esc(w.name)} : ${esc(w.text)}`).join('\n')}` : '',
      `\n<a href="${base}/app/report">Read the report with its sources</a>`,
    ].filter(Boolean)
    if (budget.left < 2) break
    if (u.telegram_chat_id) await sendTelegram(env, budget, u.telegram_chat_id, lines.join('\n'))
    else if (u.email) await sendEmail(env, budget, u.email, `Spark · weekly report ${view.week}`, lines.join('<br>'))
    sent++
  }
  await env.DB.prepare(`UPDATE reports SET status = 'sent', sent_at = ? WHERE id = ?`).bind(now(), reportId).run()
  return sent
}

/** Telegram bot webhook: /start <userId> links a chat to a Spark user */
export async function telegramWebhook(env: Env, update: any) {
  const msg = update?.message
  if (!msg?.text || !msg.chat?.id) return
  const budget = new Budget(2)
  const [cmd, arg] = String(msg.text).trim().split(/\s+/)
  if (cmd === '/start' && arg) {
    const res = await env.DB.prepare('UPDATE users SET telegram_chat_id = ?, updated_at = ? WHERE id = ?').bind(String(msg.chat.id), now(), arg).run()
    await sendTelegram(
      env,
      budget,
      String(msg.chat.id),
      res.meta.changes ? 'Connected. You will get the weekly report and critical alerts for the projects you follow here.' : 'Invalid link: open it from the Spark Settings page.',
    )
  } else if (cmd === '/stop') {
    await env.DB.prepare('UPDATE users SET telegram_chat_id = NULL WHERE telegram_chat_id = ?').bind(String(msg.chat.id)).run()
    await sendTelegram(env, budget, String(msg.chat.id), 'Notifications stopped. Use /start from Spark to turn them back on.')
  }
}
