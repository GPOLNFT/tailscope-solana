"use client";

import React from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Coins,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";

interface Props {
  onNavigateTab: (tab: "backtest" | "wallet" | "rwa") => void;
}

export function HowToUseTab({ onNavigateTab }: Props) {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Intro Hero */}
      <div className="rounded-2xl border border-[#1c2938] bg-gradient-to-br from-[#0d151e] to-[#0a1017] p-6">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-300 mb-3">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Quick Start Guide · No Wallet Required
        </div>
        <h1 className="text-2xl font-bold text-white tracking-tight">
          How to Use TailScope in 60 Seconds
        </h1>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-3xl">
          TailScope helps Solana traders and liquidity providers check the{" "}
          <strong className="text-white">real math</strong> behind long-tail DEX pools and
          tokenized stocks (RWAs) using live CoinGecko Analyst data. Every calculation is
          deterministic—no guesswork, no AI hallucinations.
        </p>
      </div>

      {/* Wallet Safety Banner */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-start gap-3">
        <Lock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-300 space-y-1">
          <div className="font-semibold text-emerald-200">
            100% Read-Only Safe · Wallet Connection Is Optional
          </div>
          <p className="text-slate-400 leading-relaxed">
            You do <strong className="text-slate-200">not</strong> need to connect a wallet to
            backtest pools, inspect token safety, or audit any Solana address—just paste any public
            address or click <strong className="text-slate-200">Demo Active Trader</strong>. Wallet
            connection is only used if you optionally choose to sign a Solana Memo Risk Attestation.
            (Note: Some wallets automatically display a generic &ldquo;new domain&rdquo; warning on
            newly deployed <code className="text-emerald-300">.vercel.app</code> subdomains before
            they are allowlisted.)
          </p>
        </div>
      </div>

      {/* 3 Simple Steps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </span>
              <span className="text-xs font-mono text-slate-500">Step 1</span>
            </div>
            <h2 className="text-base font-semibold text-white">
              Backtest Real LP Returns
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Pick any Solana pool from the left explorer (Trending, RWA Pairs, or Search). Set
              your capital, timeframe (<strong className="text-slate-200">72h</strong> or{" "}
              <strong className="text-slate-200">30d</strong>), and range strategy to see whether LP
              fees actually beat simply holding 50/50 after Impermanent Loss.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("backtest")}
            className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-medium text-emerald-300 transition"
          >
            Open LP Backtester <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="h-8 w-8 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </span>
              <span className="text-xs font-mono text-slate-500">Step 2</span>
            </div>
            <h2 className="text-base font-semibold text-white">
              Audit Any Wallet&apos;s Slippage
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Paste any Solana address (or click <strong className="text-slate-200">Demo Active Trader</strong>).
              TailScope pulls realized PnL (including tokenized stocks like{" "}
              <code className="text-emerald-300">NVDAx</code>) and compares each DEX swap against
              CoinGecko hourly OHLCV candles to grade execution from <strong className="text-slate-200">A to F</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("wallet")}
            className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-300 transition"
          >
            Open Wallet Auditor <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="h-8 w-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center">
                <Coins className="w-4 h-4" />
              </span>
              <span className="text-xs font-mono text-slate-500">Step 3</span>
            </div>
            <h2 className="text-base font-semibold text-white">
              Track RWA Spreads &amp; Size Safely
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Check live basis spreads between Solana tokenized equities (<code className="text-emerald-300">NVDAx</code>,{" "}
              <code className="text-emerald-300">SPCX</code>, <code className="text-emerald-300">MU</code>) and
              CoinGecko global benchmarks. Jump straight into any RWA pool and use{" "}
              <strong className="text-slate-200">Snap to 1% Safe Cap</strong> before routing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("rwa")}
            className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-medium text-amber-300 transition"
          >
            Open RWA Matrix <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Plain-English Metrics Reference */}
      <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Key Terms Explained Simply
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-3">
            <div className="font-semibold text-slate-200">Net LP vs 50/50 HODL</div>
            <p className="text-slate-400 mt-1">
              Positive green number means trading fees earned were larger than Impermanent Loss—being
              an LP beat just holding the tokens.
            </p>
          </div>
          <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-3">
            <div className="font-semibold text-slate-200">Max Size (&le;1% Impact)</div>
            <p className="text-slate-400 mt-1">
              The largest single swap in USD you can place in a pool without pushing its price more
              than 1% against yourself.
            </p>
          </div>
          <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-3">
            <div className="font-semibold text-slate-200">
              Est. Execution Deviation (bps)
            </div>
            <p className="text-slate-400 mt-1">
              100 bps = 1.00%. Compares executed swap price against the nearest CoinGecko hourly
              pool OHLCV close as an estimated execution deviation benchmark (not tick-level quote
              slippage).
            </p>
          </div>
          <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-3">
            <div className="font-semibold text-slate-200">Token Risk Score (0–100)</div>
            <p className="text-slate-400 mt-1">
              Lower is safer. Checks GeckoTerminal verification, active Mint/Freeze authorities,
              Top-10 wallet concentration, and pool TVL depth.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
