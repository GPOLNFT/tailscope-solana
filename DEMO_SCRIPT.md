# TailScope — 3-Minute Demo Video Script (Hackathon Submission)

**Target length:** 2:30 – 2:50 (under the strict 3-minute limit)

## 0:00 – 0:25 | The Hook & Problem
- **Screen:** TailScope Tab 1 (`LP Backtester & Pool Risk`).
- **Voiceover:** "On Solana, headline LP APRs and thin long-tail pools trap traders and liquidity providers. Most dashboards ignore Impermanent Loss, pool decay, and pre-trade slippage—and nobody benchmarks whether your past DEX swaps actually got fair execution. This is **TailScope**, built for the Trading & Financial Markets track using the CoinGecko Analyst API and Solana."

## 0:25 – 1:15 | Module 1: Historical LP Backtest (Fees vs. Impermanent Loss) & Token Risk
- **Action:** Click a trending Solana pool (`STONK / SOL`) -> toggle **30 Days (Daily)** and switch from **Full Range** to **2x CLMM**. Click **"How It's Calculated"** to show transparent math & endpoints.
- **Voiceover:** "TailScope pulls historical pool OHLCV from CoinGecko, simulates `x*y=k` and concentrated CLMM positions, and compares cumulative fees minus Impermanent Loss directly against a 50/50 HODL benchmark. Below, it inspects CoinGecko's onchain token info—mint/freeze authorities, GT Score, and Top-10 holder concentration—and computes your max safe order size for <=1% price impact."

## 1:15 – 1:50 | Module 2: Solana Execution & Pre-Trade Attestation
- **Action:** Use the **Pre-Trade Liquidity Sizing** slider, click **"Snap to 1% Safe Cap"**, and click **"Sign Solana Memo Check"** (or show the **Copy Solana Blink URL** / Jupiter route). Then switch to **Tab 2: Wallet Execution & Slippage Audit** and click **Demo Active Trader** (or connect Phantom).
- **Voiceover:** "Users can sign an onchain Solana Action Memo attesting their risk cap before routing via Jupiter. In the Wallet Execution Auditor, TailScope pulls a Solana wallet's swaps, realized PnL—including tokenized stocks like NVDAx—and benchmarks every swap against hourly pool OHLCV candles to calculate estimated USD deviation from the hourly reference in basis points."

## 1:50 – 2:30 | Module 3: RWA & Long-Tail Matrix + Closing
- **Action:** Switch to **Tab 3: Tokenized Assets (RWA)**, show Gold/Nvidia/SpaceX benchmarks alongside Solana `rwa_stock` pools (`Warren / BRK.Bx`, `SI / NVDAx`), and click **Backtest ->** on one pool to jump back into Tab 1.
- **Voiceover:** "Finally, TailScope pairs CoinGecko's `/rwas/markets` benchmarks with Solana DEX pools trading against tokenized equities via Megafilter—bringing TradFi and Solana's long tail into one verifiable risk terminal. All code, tests, and setup instructions are in the public GitHub repo."
