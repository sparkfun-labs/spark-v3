import type { Env } from './env'
import { handleApi } from './api'
import { tick } from './scheduler'

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(req, env, url)
      } catch (e) {
        console.error(e)
        return new Response(JSON.stringify({ error: 'internal error' }), { status: 500, headers: { 'content-type': 'application/json' } })
      }
    }
    void ctx
    return env.ASSETS.fetch(req)
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      tick(env).then((log) => console.log(log.join('\n'))),
    )
  },
} satisfies ExportedHandler<Env>
