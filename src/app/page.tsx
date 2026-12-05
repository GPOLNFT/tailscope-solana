import React, { Suspense } from "react";
import { TailScopeTerminal } from "@/components/TailScopeTerminal";
import { getPoolDeepAnalysis, getSolanaPools } from "@/lib/coingecko";

const DEFAULT_POOL_ADDRESS = "zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX";

async function TerminalWithParams({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string; tab?: string; wallet?: string }>;
}) {
  const params = await searchParams;
  const initialTab =
    params.tab === "wallet" || params.tab === "rwa" || params.tab === "guide"
      ? params.tab
      : "backtest";
  const targetPool = params.pool?.trim() || DEFAULT_POOL_ADDRESS;

  const [poolsRes, backtestRes] = await Promise.all([
    getSolanaPools("trending").catch(() => null),
    getPoolDeepAnalysis({
      poolAddress: targetPool,
      timeframe: "hour",
      limit: 72,
      capitalUsd: 2500,
      feeTierBps: 25,
      rangeMultiplier: 1,
    }).catch(() => null),
  ]);

  return (
    <TailScopeTerminal
      initialPool={targetPool}
      initialTab={initialTab}
      initialWallet={params.wallet}
      initialPools={poolsRes?.pools}
      initialBacktest={backtestRes ?? undefined}
    />
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string; tab?: string; wallet?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070b0f] flex items-center justify-center text-xs font-mono text-slate-400">
          Initializing TailScope Terminal...
        </div>
      }
    >
      <TerminalWithParams searchParams={searchParams} />
    </Suspense>
  );
}
