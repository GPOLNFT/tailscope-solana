import React, { Suspense } from "react";
import { TailScopeTerminal } from "@/components/TailScopeTerminal";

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

  return (
    <TailScopeTerminal
      initialPool={params.pool}
      initialTab={initialTab}
      initialWallet={params.wallet}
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
