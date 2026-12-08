/**
 * Coins listed on the Spark app.
 *
 * Prices and liquidity are refreshed live from Jupiter (see useLiveCoins); the values below are the 2026-11-27 fallback.
 * Real (from Sparkv2/src/data/ideas.ts): name, ticker, mint, ICO price, supply, prices/ATH snapshots,
 * raise amounts, investors, builders, socials, descriptions and LFOWN proposals.
 * PLACEHOLDER until wired on-chain: `treasury`, `holders`, ATH of KREW/DRAWUP, COPE raise progress, majors' refPrice.
 */
export type Proposal = {
  id: string
  title: string
  summary: string
  status: 'passed' | 'failed' | 'live' | 'draft'
  createdAt: string
  pass?: number
  fail?: number
  volumeUsd?: number
}

export type Coin = {
  /** major: blue-chip asset (SOL, BTC, ETH) · ownership: MetaDAO ownership coin with a DAO treasury */
  kind: 'major' | 'ownership'
  slug: string
  ticker: string
  name: string
  tagline: string
  category: string
  image: string
  mint: string
  status: 'trading' | 'raise' | 'upcoming'
  icoPrice: number
  /** Last price in USD */
  price: number
  ath?: number
  /** 24h change in %, from Jupiter when live */
  change24h?: number
  /** Pool liquidity in USD (Jupiter) */
  liquidity?: number
  /** Price at the start of the chart window (majors: 180 days ago) */
  refPrice?: number
  /** Total supply in tokens (circulating for majors) */
  supply: number
  /** USDC committed during the raise */
  committed: number
  /** USDC kept by the treasury at close */
  accepted: number
  goal: number
  investors: number
  holders: number
  /** USDC currently held by the DAO treasury */
  treasury: number
  monthlyBudget: number
  launchedAt: string
  raiseEndsAt?: string
  builders: { name: string; url?: string }[]
  socials: { website?: string; telegram?: string; x?: string }
  about: string[]
  proposals: Proposal[]
}

export const COINS: Coin[] = [
  {
    kind: 'major',
    slug: 'btc',
    ticker: 'BTC',
    name: 'Bitcoin',
    tagline: 'The hardest money ever made, held on Solana as Coinbase Wrapped BTC (cbBTC).',
    category: 'Store of value',
    image: '/assets/btc.svg',
    mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
    status: 'trading',
    icoPrice: 0,
    refPrice: 91_400,
    price: 59_071.5,
    change24h: -1.59,
    liquidity: 17_960_766,
    supply: 19_950_000,
    committed: 0,
    accepted: 0,
    goal: 0,
    investors: 0,
    holders: 33_000,
    treasury: 0,
    monthlyBudget: 0,
    launchedAt: '2024-10-08T16:54:05Z',
    builders: [],
    socials: { website: 'https://bitcoin.org' },
    about: [
      'Bitcoin is a fixed-supply digital asset: 21 million coins, issued on a known schedule and secured by the largest proof-of-work network.',
      'On Spark you hold it as cbBTC, Coinbase Wrapped BTC on Solana: each token is backed 1:1 by bitcoin held by Coinbase, and can be redeemed for native BTC through Coinbase.',
    ],
    proposals: [],
  },
  {
    kind: 'major',
    slug: 'sol',
    ticker: 'SOL',
    name: 'Solana',
    tagline: 'The native asset of Solana: pays fees, secures the network through staking.',
    category: 'Layer 1',
    image: '/assets/sol.svg',
    mint: 'So11111111111111111111111111111111111111112',
    status: 'trading',
    icoPrice: 0,
    refPrice: 138,
    price: 70.52,
    change24h: 0.76,
    liquidity: 765_050_821,
    supply: 565_000_000,
    committed: 0,
    accepted: 0,
    goal: 0,
    investors: 0,
    holders: 0,
    treasury: 0,
    monthlyBudget: 0,
    launchedAt: '2024-06-05T08:55:25Z',
    builders: [],
    socials: { website: 'https://solana.com' },
    about: [
      'SOL is the native token of Solana, a high-throughput proof-of-stake blockchain. It pays transaction fees and is staked to validators to secure the network.',
      'Every ownership coin on Spark lives on Solana, so SOL is the base layer of the whole platform.',
    ],
    proposals: [],
  },
  {
    kind: 'major',
    slug: 'eth',
    ticker: 'ETH',
    name: 'Ethereum',
    tagline: 'The asset of the largest smart-contract network, bridged to Solana via Wormhole.',
    category: 'Layer 1',
    image: '/assets/eth.svg',
    mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
    status: 'trading',
    icoPrice: 0,
    refPrice: 2_950,
    price: 1_641.29,
    change24h: -1.9,
    liquidity: 14_620_175,
    supply: 120_700_000,
    committed: 0,
    accepted: 0,
    goal: 0,
    investors: 0,
    holders: 0,
    treasury: 0,
    monthlyBudget: 0,
    launchedAt: '2024-06-07T10:45:14Z',
    builders: [],
    socials: { website: 'https://ethereum.org' },
    about: [
      'ETH secures Ethereum, the largest smart-contract network, and pays for its computation.',
      'On Spark you hold it as Wormhole-bridged ETH on Solana.',
    ],
    proposals: [],
  },
  {
    kind: 'ownership',
    slug: 'lfown',
    ticker: 'LFOWN',
    name: 'LFOwn',
    tagline: 'A memecoin launchpad paired with ownership coins.',
    category: 'Launchpad',
    image: '/ideas/idea-lfown.png',
    mint: '5gDnzAC4EEFmTjFzFjHUXS7wx5Cdvi2NTKGZT61meta',
    status: 'trading',
    icoPrice: 0.001,
    price: 0.00107,
    liquidity: 2401,
    ath: 0.113,
    supply: 12_900_000,
    committed: 31727,
    accepted: 10000,
    goal: 10000,
    investors: 28,
    holders: 412,
    treasury: 10_420,
    monthlyBudget: 58.71,
    launchedAt: '2026-09-08T10:32:33Z',
    builders: [{ name: 'Spark', url: 'https://x.com/JustSparkIdeas' }],
    socials: { website: 'https://letsfuckingown.fun/', telegram: 'https://t.me/c/sparkdotfun/9868', x: 'https://x.com/LFOWNDOTFUN' },
    about: [
      'LFOwn is a memecoin launchpad where the pair asset is a MetaDAO ownership coin instead of USDC, SOL or stocks — built on the thesis that Solana wins paired memecoins.',
      'A forked bonding curve with SOL replaced by an ownership coin, and launcher fees routed back to the LFOWN DAO treasury. Every meme launched splits its fees 50/50 between its creator and the treasury.',
      'The raise closed at $31.7K committed. The product is live and has already sent fees to the treasury.',
    ],
    proposals: [
      {
        id: 'LFOWN-002',
        title: 'Recognize Spark as Core Contributor and Authorize a $58.71/mo Allowance',
        summary: 'Recognizes Spark as core contributor and authorizes a $58.71/month allowance for infrastructure and the X account. No fee share, no salary.',
        status: 'passed',
        createdAt: '2026-09-10T11:34:00Z',
        pass: 0.0032,
        fail: 0.003145,
        volumeUsd: 66,
      },
      {
        id: 'LFOWN-001',
        title: 'Recognize LFOwn’s Operators and Authorize a $58.71/mo Allowance',
        summary: 'Recognizes Mathis and Ewan as operators, with a $58.71/month allowance and a performance package of 1 LFOWN token.',
        status: 'draft',
        createdAt: '2026-09-10T10:40:00Z',
      },
    ],
  },
  {
    kind: 'ownership',
    slug: 'accrue',
    ticker: 'ACCRUE',
    name: 'Accrue',
    tagline: 'Yield on tokenized stocks, fully on-chain.',
    category: 'DeFi · Stocks',
    image: '/ideas/idea-accrue.svg',
    mint: '31hoVYavdrwYVcbWoZtXpUvf84D5Zroqai2wSnkAmeta',
    status: 'trading',
    icoPrice: 0.001,
    price: 0.000911,
    liquidity: 346,
    ath: 0.00237,
    supply: 12_900_000,
    committed: 46787.5,
    accepted: 10000,
    goal: 10000,
    investors: 34,
    holders: 268,
    treasury: 10_000,
    monthlyBudget: 0,
    launchedAt: '2026-09-15T16:17:00Z',
    builders: [],
    socials: { telegram: 'https://t.me/c/sparkdotfun/10203' },
    about: [
      'Accrue is a vault where you deposit tokenized stocks and earn extra yield on them. Every step happens on-chain, rules are enforced by code, and there is no human in the loop.',
      'Deposit xStocks → post them as collateral on a Solana lending market → borrow USDC → deploy it into a transparent yield strategy → the spread accrues to depositors, with a performance fee to the DAO.',
      'There is no team yet. 100% of the funds sit in a multisig and nothing unlocks without a decision market approving it.',
    ],
    proposals: [],
  },
  {
    kind: 'ownership',
    slug: 'predict',
    ticker: 'PREDICT',
    name: 'AMM Prediction Market',
    tagline: 'The open-source prediction-market AMM engine, live on Solana.',
    category: 'DeFi',
    image: '/ideas/idea-predict-v2.jpg',
    mint: '5FtV5gisCyCqJHsiCne4pX2r6d2YPRF9Kcfx2DKvmeta',
    status: 'trading',
    icoPrice: 0.001,
    price: 0.000856,
    liquidity: 2148,
    ath: 0.00517,
    supply: 12_900_000,
    committed: 70134,
    accepted: 10000,
    goal: 10000,
    investors: 28,
    holders: 301,
    treasury: 10_000,
    monthlyBudget: 0,
    launchedAt: '2026-09-22T16:08:19Z',
    builders: [{ name: 'Mathis_btc' }],
    socials: { website: 'https://predict-pm-amm.dev/', telegram: 'https://t.me/c/sparkdotfun/4496', x: 'https://x.com/Predict_PM_AMM' },
    about: [
      'PREDICT was funded on Spark in Season 1. Mathis_btc won the build and shipped pmAMM, an AMM-based prediction market, open source on GitHub.',
      'In Season 2 it relaunched with its own on-chain raise. The engine exists, the apps don’t: builders compete for the treasury, and a decision market picks the winner.',
      'The vision: an open, permissionless prediction-market layer on top of Omnipair’s unified liquidity.',
    ],
    proposals: [],
  },
  {
    kind: 'ownership',
    slug: 'basket',
    ticker: 'BASKET',
    name: 'Basket',
    tagline: 'Curated thematic index tokens on Solana. Mint one share, hold the whole basket.',
    category: 'DeFi · Index',
    image: '/ideas/idea-basket-2.png',
    mint: '2rNBaMg5VAr1aMNCwAPdDZVgzzdTaNDebUnNqPFNmeta',
    status: 'trading',
    icoPrice: 0.001,
    price: 0.000728,
    liquidity: 1738,
    ath: 0.0171,
    supply: 25_800_000,
    committed: 17509,
    accepted: 10000,
    goal: 10000,
    investors: 29,
    holders: 356,
    treasury: 6_250,
    monthlyBudget: 1250,
    launchedAt: '2026-08-05T16:00:19Z',
    builders: [{ name: 'GainsuGoblino', url: 'https://x.com/GainsuGoblino' }],
    socials: { website: 'https://basketsolana.xyz/', telegram: 'https://t.me/c/sparkdotfun/5240', x: 'https://x.com/basket_on_sol' },
    about: [
      'Basket turns a whole thematic portfolio into a single SPL token: mint one share and hold the entire basket — AI compute, DePIN, LSTs, bluechips, RWAs. Burn the share to get the underlying tokens back anytime.',
      'Two curation models: fixed-weight baskets that rebalance on drift, and dynamic-weight baskets where weights float with the market.',
      'GainsuGoblino won the Season 1 build and came back in Season 2 to ship on mainnet. He earns tokens only through a performance package locked until February 2028.',
    ],
    proposals: [],
  },
  {
    kind: 'ownership',
    slug: 'krew',
    ticker: 'KREW',
    name: 'MimiKrew',
    tagline: 'The first collective Pokémon gacha on Solana. Fund together, rip together, own together.',
    category: 'Collectibles',
    image: '/ideas/idea-mimikrew.jpg',
    mint: '5Xg5fq7PgLNafbgXYfpWNmPhYpkSMEAqb7SPeHNdmeta',
    status: 'trading',
    icoPrice: 0.002,
    price: 0.00233,
    liquidity: 4899,
    ath: 0.0041,
    supply: 25_800_000,
    committed: 222783,
    accepted: 20000,
    goal: 20000,
    investors: 11,
    holders: 189,
    treasury: 17_100,
    monthlyBudget: 2000,
    launchedAt: '2026-10-13T16:49:32Z',
    builders: [{ name: 'Theo', url: 'https://x.com/cryp_theo' }],
    socials: { website: 'https://mimikrew.xyz/', telegram: 'https://t.me/sparkdotfun/12250', x: 'https://x.com/MimiKrew' },
    about: [
      'Collectors join public Hunts or private Krews, deposit USDC, open Pokémon packs live, then have 24 hours to buy the cards they want. The rest is resold and payouts are split pro-rata.',
      'Founded by Theo, who won the PWE build in Season 1. The raise funds 8 months on a $2,000 monthly budget, with a checkup after 3 months.',
      'Theo earns tokens only through a performance package: five tranches from 2x to 32x the raise price, locked 18 months, based on a 3-month TWAP.',
    ],
    proposals: [],
  },
  {
    kind: 'ownership',
    slug: 'drawup',
    ticker: 'DRAWUP',
    name: 'DRAWUP',
    tagline: 'A gacha for prop-firm trading challenges: pay for a draw, land a challenge, trade a funded account.',
    category: 'Prop Trading',
    image: '/ideas/idea-drawup.jpg',
    mint: '2HPNEWcxDDnLhdSmfsNPf6TC1byJXPNj6mczqY5ymeta',
    status: 'trading',
    icoPrice: 0.002,
    price: 0.00396,
    liquidity: 10369,
    ath: 0.0052,
    supply: 25_800_000,
    committed: 348006,
    accepted: 20000,
    goal: 20000,
    investors: 28,
    holders: 233,
    treasury: 17_600,
    monthlyBudget: 2000,
    launchedAt: '2026-10-20T13:00:30Z',
    builders: [{ name: 'Xris', url: 'https://x.com/xrisborg' }],
    socials: { website: 'https://drawup.xyz/', telegram: 'https://t.me/sparkdotfun/12644', x: 'https://x.com/DRAWUPxyz' },
    about: [
      'Prop-firm traders pay $60 to $2,000 per evaluation challenge. DRAWUP turns it into a draw: one draw price, a chance to land a challenge that normally costs up to $2,000, odds published upfront.',
      'drawup.xyz is live with a waitlist and the partnership with the issuing prop firm is being finalized. Next: customizable trading agents for funded accounts.',
      'Founded by Xris. The raise funds 8 months on a $2,000 monthly budget, with a performance-only founder package from 2x to 32x.',
    ],
    proposals: [],
  },
  {
    kind: 'ownership',
    slug: 'cope',
    ticker: 'COPE',
    name: 'Cope',
    tagline: 'Synthetic perpetuals on Solana: 1000x, no funding, no slippage, up to 20% of every loss paid back.',
    category: 'Perps DEX',
    image: '/ideas/idea-cope.png',
    mint: 'JCvQTE37BG4Ybn5nC7yWkFRpd2ACLaVyxM7KMM1mmeta',
    status: 'raise',
    icoPrice: 0.005,
    price: 0.005,
    supply: 25_800_000,
    committed: 38_420,
    accepted: 0,
    goal: 50000,
    investors: 41,
    holders: 0,
    treasury: 0,
    monthlyBudget: 5000,
    launchedAt: '2026-11-26T18:00:00Z',
    raiseEndsAt: '2026-11-28T18:00:00Z',
    builders: [
      { name: '0xDub', url: 'https://x.com/0xDub_' },
      { name: '0xSango', url: 'https://x.com/Sango0x' },
    ],
    socials: { website: 'https://cope.market/', telegram: 'https://t.me/sparkdotfun/13067', x: 'https://x.com/try_cope' },
    about: [
      'Cope is a synthetic perpetuals DEX on Solana: up to 1000x with no funding, no slippage and no queue, with limit, take-profit and stop-loss orders and Pyth prices.',
      'Lose a trade, own a piece of the vault: up to 20% of every loss comes back as shares of the pool you traded against, while $COPE holders own and run the protocol.',
      'Founded by 0xDub and 0xSango, with Spark as advisor. The raise funds 8 months on a $5,000 monthly budget. The founders take no salary at first and earn tokens only through a performance package.',
    ],
    proposals: [],
  },
]

export const MAJORS = COINS.filter((c) => c.kind === 'major')
export const OWNERSHIP = COINS.filter((c) => c.kind === 'ownership')
export const getCoin = (slug?: string) => COINS.find((c) => c.slug === slug)
