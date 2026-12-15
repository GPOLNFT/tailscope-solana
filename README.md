# TailScope — Solana Long-Tail LP Backtester, Execution Auditor & RWA Risk Terminal

[![CI](https://github.com/GPOLNFT/tailscope-solana/actions/workflows/ci.yml/badge.svg)](https://github.com/GPOLNFT/tailscope-solana/actions/workflows/ci.yml)

**Track:** Long Tail: Trading & Financial Markets with CoinGecko Data  
**Live App:** [https://tailscope-solana.vercel.app](https://tailscope-solana.vercel.app/)  
**Demo Video:** [https://www.youtube.com/watch?v=fxZT_fUjjPw](https://www.youtube.com/watch?v=fxZT_fUjjPw)  
**Built for:** [Long Tail: A Solana Hackathon](https://superteam.fun/earn/hackathon/long-tail) (1–15 Dec 2026)

> **Headline APRs on Solana pools lie.** TailScope shows your real LP return after Impermanent Loss, audits wallet swap execution, and sizes safe order caps before you commit capital.

TailScope is a deterministic quantitative & risk terminal for Solana's long-tail DEX pools and tokenized real-world assets (RWAs). Instead of chasing misleading headline APRs or guessing liquidity depth on thinly traded Solana pairs, TailScope combines CoinGecko Analyst onchain market history with Solana wallet execution and Actions/Blinks so traders and LPs can verify every number before committing capital.

---

## Core Modules

1. **Historical LP Backtest: Fees vs. Impermanent Loss (`1. LP Backtester & Pool Risk`)**
   - Simulates `x*y=k` full-range and closed-form CLMM (`2x`, `4x` estimated scenarios) LP positions over CoinGecko historical hourly (`72h`) and daily (`30d`) pool OHLCV candles.
   - Separates **Estimated Fee Yield (Modeled)** from **Impermanent Loss (IL)** and benchmarks net LP return directly against a **50/50 HODL portfolio**, including Max Drawdown and In-Range occupancy %.
   - Compares **Top Solana LP Venues** across Raydium, Orca, Meteora, and PumpSwap for the selected token (Est. 24h Fee APR, TVL, Volume, Max `<=1%` impact size) and supports 1-click **CSV Export** and shareable pool URLs.
   - Audits base token onchain security (`GT Score`, `GT Verified`, `Mint Authority`, `Freeze Authority`, and Top-10/20/40 holder distribution) and computes **Pre-Trade AMM Price Impact** with `<=1%` and `<=2.5%` safe order caps.

2. **Solana Wallet Execution Quality & 1h OHLCV Deviation Auditor (`2. Wallet Execution & Slippage Audit`)**
   - Connects directly to any Solana wallet (Phantom, Solflare, Backpack via Solana Wallet Standard) or audits any pasted Solana address.
   - Pulls recent onchain Solana swaps, realized/unrealized token PnLs (including tokenized stocks like `NVDAx`), and portfolio balances.
   - Benchmarks executed swap prices against hourly pool OHLCV candles to score execution in **basis points (bps)**, calculate **Estimated USD deviation from the hourly reference**, assign an **Execution Grade (A–F, or `N/A` when benchmarked trades `< 2`)**, and export swap-by-swap audit CSVs.

3. **Tokenized Assets (RWA) & Long-Tail Matrix (`3. Tokenized Assets (RWA) & Long-Tail Pairs`)**
   - Tracks **Solana Onchain RWA Basis / Premium** (`NVDAx`, `SPCX`, `LLY`, `MU`, `BRK.Bx`) comparing live Solana DEX prices against CoinGecko `/rwas/markets` benchmarks in basis points.
   - Surfaces Solana DEX pools paired against tokenized equities (`quote_token_preset=rwa_stock`) with one-click jumping straight into the LP Backtester.

---

## How Coingecko API is used

TailScope relies on CoinGecko's Analyst / Onchain API (`src/lib/coingecko.ts`) with server-side TTL caching so requests stay fast and within rate limits:

* `GET /onchain/networks/solana/trending_pools` — Discovers active Solana long-tail pools.
* `GET /onchain/networks/solana/new_pools` — Surfaces newly launched Solana pools.
* `GET /onchain/search/pools?network=solana` — Searches Solana pools by token symbol, name, or address.
* `GET /onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock` — Filters Solana DEX pools paired against tokenized stocks.
* `GET /onchain/networks/solana/pools/{pool_address}` — Fetches live reserve TVL, 24h volume, and base/quote token metadata.
* `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}` — Powers the historical LP backtester and wallet swap benchmark.
* `GET /onchain/networks/solana/pools/{pool_address}/trades` — Streams recent onchain DEX swaps with one-click trader wallet auditing.
* `GET /onchain/networks/solana/tokens/{address}/info` — Retrieves `gt_score`, `gt_verified`, `mint_authority`, `freeze_authority`, and Solana holder distribution (`top_10`, `11_20`, `21_40`, `rest`).
* `GET /onchain/networks/solana/wallets/{address}/trades`, `GET /onchain/wallets/{address}/pnl?networks=solana`, and `GET /onchain/wallets/{address}/balances?networks=solana` — Powers the Solana Wallet Execution & Slippage Auditor.
* `GET /rwas/markets` — Supplies tokenized stock and commodity benchmarks.

**Attribution:** Market and onchain data powered by [CoinGecko API](https://www.coingecko.com/en/api).

---

## How Solana is used

* **Solana Wallet Standard Integration (`src/components/SolanaProvider.tsx`):** Users connect Phantom, Solflare, Backpack, or any Wallet Standard wallet to load their real Solana trading history and sign transactions (100% optional—all analytics also run read-only without connecting).
* **Solana Onchain Market & Token Security Coverage:** Evaluates Solana DEX pools (Raydium, Orca, Meteora, PumpSwap), SPL token authorities (`mint_authority`, `freeze_authority`), and Solana wallet PnL/swaps.
* **Solana Actions / Blinks Verified Risk Snapshot (`src/app/api/actions/safe-swap/route.ts` & `src/app/actions.json/route.ts`):** Re-fetches authoritative pool reserves directly from CoinGecko on the server by `poolAddress`, validates order bounds, and constructs a Solana Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) `VerifiedRiskSnapshot` transaction with timestamp and AMM impact estimate before routing swaps via Jupiter.

---

## Quantitative Math & Verification (`src/lib/math.ts`)

All financial metrics are deterministic and verified by unit tests in `src/lib/__tests__/math.test.ts` (`npm test`):

* **Full-Range `x*y=k` Impermanent Loss:** `IL(r) = (2 * sqrt(r) / (1 + r)) - 1` where `r = Close_t / Entry_0` (e.g., `2x` price move = `-5.719%`).
* **Concentrated Liquidity (`[Pa, Pb]`) Inventory Valuation:** Closed-form CLMM position value `V(r) = L * (1/sqrt(r_c) - 1/sqrt(r_b)) * r + L * (sqrt(r_c) - sqrt(r_a))` clamped to `[Pa, Pb]`, cleanly locking into 100% single-asset exposure outside the range. Concentrated fee yield is explicitly labeled as an *Estimated CLMM Scenario* since CoinGecko OHLCV does not expose tick-level TVL distribution.
* **AMM Depth & Safe Order Cap:** Estimates constant-product price impact via `Impact = OrderUSD / ((ReserveUSD / 2) + OrderUSD)` and solves the inverse for `<= 1.0%` and `<= 2.5%` caps (depth estimate, not an execution guarantee).
* **Wallet Execution Benchmark:** Compares executed DEX swap USD prices against the nearest CoinGecko hourly pool OHLCV close (`Est. Execution Deviation vs. 1h OHLCV` in bps).
* **Hackathon Build Window:** Built from scratch starting **1 Dec 2026** specifically for the CoinGecko × Superteam Long Tail Hackathon.

---

## Setup & Local Run

### 1. Prerequisites
* Node.js `>= 20` (tested on Node `24.12.0`)
* A CoinGecko Analyst/Pro API key (or Demo key; falls back to public/demo mode if omitted)

### 2. Installation
```bash
git clone https://github.com/GPOLNFT/tailscope-solana.git
cd tailscope-solana
npm install
```

### 3. Environment Variables
Copy `.env.example` to `.env.local` and add your own CoinGecko API key (**never commit `.env.local`**):

```bash
cp .env.example .env.local
```

```env
COINGECKO_API_KEY=your_coingecko_analyst_api_key_here
COINGECKO_API_TIER=pro
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_SOLANA_NETWORK=mainnet-beta
```

### 4. Run Tests & Development Server
```bash
# Run deterministic quantitative math & security unit tests
npm test

# Start local dev server
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Screenshots & Key Views

### 1. LP Reality Backtester & Pool Risk (`/`)
Pool Explorer (`Trending`, `RWA Pairs`, `New Pools`, search), `Net LP vs 50/50 HODL` comparison curve, `Top Solana LP Venues` comparison table, Onchain Token Risk Audit, Pre-Trade AMM Price Impact & Solana Blink Memo Attestation, and CSV export.

![LP Backtester & Pool Risk](docs/screenshots/01-lp-backtester.png)

### 2. Wallet Execution & Slippage Audit (`/?tab=wallet`)
Connected Solana wallet or pasted address audit with Execution Grade (`A–F`), realized token PnLs, swap-by-swap OHLCV benchmark deltas (bps), and CSV export.

![Wallet Execution & Slippage Audit](docs/screenshots/02-wallet-audit.png)

### 3. Tokenized Assets (RWA) & Long-Tail Matrix (`/?tab=rwa`)
Live Solana onchain RWA basis/premium tracker (`NVDAx`, `SPCX`, `MU`, etc.) vs CoinGecko global RWA benchmarks + Solana RWA-paired pools with 1-click LP backtesting.

![Tokenized Assets & Long-Tail Matrix](docs/screenshots/03-rwa-matrix.png)

### 4. How to Use Guide (`/?tab=guide`)
Simple 3-step quick-start guide, plain-English glossary, and read-only safety guarantee (no wallet connection required).

![How to Use Guide](docs/screenshots/04-how-to-use.png)

---

## What's Next

TailScope today helps Solana traders and LPs verify pool returns, swap costs, and RWA spreads before committing capital. Next, we plan to evolve it into an everyday pre-trade companion:

* **Instant Position Alerts:** Notify LPs when a concentrated pool moves out of range or when Impermanent Loss begins eroding fee gains.
* **Live Pool Rebalance Planner:** Show clear, one-click range adjustments so LPs can compare staying put vs. rebalancing before paying gas or swap fees.
* **Portfolio-Wide LP Tracking:** Track multiple active Solana LP positions in one clean view, showing true net profit after IL and execution costs.
* **Deeper RWA & Market Hours Context:** Highlight stock market open/close windows alongside onchain RWA spreads so users immediately see why a tokenized equity trades at a premium or discount.

---

## License

This project is licensed under the [MIT License](LICENSE).
