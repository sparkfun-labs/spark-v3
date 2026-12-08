/**
 * Season 2 raises, snapshot from Sparkv2/src/data/ideas.ts.
 * raised = USDC committed, goal = minimum raise.
 */
export type Idea = {
  ticker: string
  name: string
  tagline: string
  category: string
  image: string
  raised: number
  goal: number
  funders: number
}

export const IDEAS: Idea[] = [
  { ticker: 'DRAWUP', name: 'DRAWUP', tagline: 'A gacha for prop-firm trading challenges.', category: 'Prop Trading', image: '/ideas/idea-drawup.jpg', raised: 348006, goal: 20000, funders: 28 },
  { ticker: 'KREW', name: 'MimiKrew', tagline: 'Fund together, rip together, own together.', category: 'Collectibles', image: '/ideas/idea-mimikrew.jpg', raised: 222783, goal: 20000, funders: 11 },
  { ticker: 'PREDICT', name: 'Predict', tagline: 'Open-source prediction-market AMM engine.', category: 'DeFi', image: '/ideas/idea-predict-v2.jpg', raised: 70134, goal: 10000, funders: 28 },
  { ticker: 'ACCRUE', name: 'Accrue', tagline: 'Yield on tokenized stocks, fully on-chain.', category: 'DeFi · Stocks', image: '/ideas/idea-accrue.svg', raised: 46787, goal: 10000, funders: 34 },
  { ticker: 'LFOWN', name: 'LFOwn', tagline: 'A launchpad paired with ownership coins.', category: 'Launchpad', image: '/ideas/idea-lfown.png', raised: 31727, goal: 10000, funders: 28 },
  { ticker: 'BASKET', name: 'Basket', tagline: 'Mint one share, hold the whole basket.', category: 'Index', image: '/ideas/idea-basket-2.png', raised: 17509, goal: 10000, funders: 29 },
]

/** Track record: Season 1 kept $51K, Season 2 raises are capped at their goal once filled. */
export const TRACK_RECORD = [
  { label: 'Total raised', value: '$131K+' },
  { label: 'Committed in Season 2', value: '$737K+' },
  { label: 'Ideas funded', value: '11' },
  { label: 'Avg. oversubscription', value: '7.5x' },
]

export const PARTNERS = [
  { name: 'SwissBorg', logo: '/ideas/partner-swissborg.png' },
  { name: 'Omnipair', logo: '/ideas/partner-omnipair.png' },
  { name: 'Global Dollar', logo: '/ideas/partner-globaldollar.png' },
]

export const usd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `$${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}K` : `$${n.toFixed(0)}`
