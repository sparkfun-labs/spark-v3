export interface Env {
  DB: D1Database
  ASSETS: Fetcher

  // Collection
  RESOLVED_API_KEY: string
  TWITTERAPI_KEY?: string
  HELIUS_API_KEY?: string
  /** Daily price history for the price/NAV chart (a demo key is enough) */
  COINGECKO_API_KEY?: string
  /** Set to 1 with a paid CoinGecko key (pro-api host) */
  COINGECKO_PRO?: string

  // Summaries
  ANTHROPIC_API_KEY?: string

  // Notifications
  TELEGRAM_BOT_TOKEN?: string
  TELEGRAM_BOT_USERNAME?: string
  TELEGRAM_WEBHOOK_SECRET?: string
  RESEND_API_KEY?: string
  EMAIL_FROM?: string

  // Access
  ADMIN_TOKEN: string
  INGEST_TOKEN: string
  PUBLIC_URL?: string
}

export type Project = {
  slug: string
  name: string
  ticker: string | null
  mint: string | null
  image: string | null
  tagline: string | null
  description: string | null
  x_handle: string | null
  team_x: string
  telegram: string | null
  telegram_public: string | null
  telegram_chat_id: string | null
  links: string
  search_terms: string
  tier: 'v1' | 'later'
  enabled: number
  ico_price: number | null
  ico_started_at: string | null
  kind: 'ownership' | 'dao'
  status: 'active' | 'wound_down'
}

export type Item = {
  id: string
  slug: string
  source: 'x_project' | 'x_team' | 'x_search' | 'telegram' | 'grok' | 'resolved'
  kind: string
  author: string | null
  url: string | null
  text: string | null
  ts: string
  meta?: Record<string, unknown>
}
