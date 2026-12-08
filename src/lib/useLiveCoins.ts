import { useEffect, useState } from 'react'
import { COINS, type Coin } from '../data/coins'

/*
 * Live prices from the Jupiter Price API, called from the browser (it allows CORS).
 * One batched request for every listed mint, refreshed every minute and shared by all components.
 */
const JUPITER_PRICE = 'https://lite-api.jup.ag/price/v3'
const TTL_MS = 60_000

type Live = { price: number; change24h?: number; liquidity?: number }
let live: Record<string, Live> = {}
let lastFetch = 0
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()

async function refresh() {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const ids = COINS.filter((c) => c.status === 'trading').map((c) => c.mint)
      const res = await fetch(`${JUPITER_PRICE}?ids=${ids.join(',')}`)
      if (res.ok) {
        const data = (await res.json()) as Record<string, { usdPrice?: number; priceChange24h?: number; liquidity?: number } | null>
        const next: Record<string, Live> = {}
        for (const [mint, info] of Object.entries(data)) {
          if (typeof info?.usdPrice === 'number' && info.usdPrice > 0) {
            next[mint] = { price: info.usdPrice, change24h: info.priceChange24h, liquidity: info.liquidity }
          }
        }
        live = { ...live, ...next }
        lastFetch = Date.now()
        listeners.forEach((l) => l())
      }
    } catch {
      // Offline or rate limited: keep the snapshot prices
    } finally {
      inflight = null
    }
  })()
  return inflight
}

const merge = (c: Coin): Coin => {
  const l = live[c.mint]
  if (!l) return c
  return { ...c, price: l.price, change24h: l.change24h ?? c.change24h, liquidity: l.liquidity ?? c.liquidity }
}

/** Every coin with its live price merged in (snapshot values until Jupiter answers). */
export function useLiveCoins(): Coin[] {
  const [, setTick] = useState(0)
  useEffect(() => {
    const onUpdate = () => setTick((t) => t + 1)
    listeners.add(onUpdate)
    if (Date.now() - lastFetch > TTL_MS) refresh()
    const timer = setInterval(refresh, TTL_MS)
    return () => {
      listeners.delete(onUpdate)
      clearInterval(timer)
    }
  }, [])
  return COINS.map(merge)
}

export const isLive = (c: Coin) => Boolean(live[c.mint])
