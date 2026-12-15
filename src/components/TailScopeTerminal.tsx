"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Coins,
  Database,
  Download,
  ExternalLink,
  HelpCircle,
  Layers,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { HowToUseTab } from "./HowToUseTab";
import { LpComparisonChart } from "./LpComparisonChart";
import { OrderImpactSimulator } from "./OrderImpactSimulator";
import { TailScopeLogo } from "./TailScopeLogo";
import { TokenRiskCard } from "./TokenRiskCard";
import { downloadCsv, formatPct, formatUsd, shortAddress } from "@/lib/format";
import type {
  LpBacktestResult,
  OhlcvCandle,
  PoolSummary,
  PoolTrade,
  ProvenanceInfo,
  RwaMarketItem,
  RwaSolanaSpreadItem,
  SiblingPoolVenue,
  TokenSecurityInfo,
  WalletAuditResult,
} from "@/lib/types";

const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then(
      (mod) => mod.WalletMultiButton
    ),
  { ssr: false }
);

type TabId = "backtest" | "wallet" | "rwa" | "guide";
type PoolCategory = "trending" | "rwa" | "new" | "search";

interface BacktestPayload {
  pool: PoolSummary;
  candles: OhlcvCandle[];
  trades: PoolTrade[];
  siblingPools: SiblingPoolVenue[];
  tokenSecurity: TokenSecurityInfo | null;
  backtest: LpBacktestResult;
  provenance: ProvenanceInfo;
}

const DEFAULT_POOL_ADDRESS = "zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX";
const PRESET_WALLET = "4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH";

export function TailScopeTerminal({
  initialPool,
  initialTab = "backtest",
  initialWallet,
  initialPools,
  initialBacktest,
}: {
  initialPool?: string;
  initialTab?: TabId;
  initialWallet?: string;
  initialPools?: PoolSummary[];
  initialBacktest?: BacktestPayload;
}) {
  const { publicKey } = useWallet();
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);

  // Pool explorer state
  const [poolCategory, setPoolCategory] = useState<PoolCategory>("trending");
  const [searchQuery, setSearchQuery] = useState("");
  const [pools, setPools] = useState<PoolSummary[]>(initialPools ?? []);
  const [poolsLoading, setPoolsLoading] = useState(!initialPools);
  const [poolsError, setPoolsError] = useState<string | null>(null);
  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string>(
    initialPool || DEFAULT_POOL_ADDRESS
  );

  // Backtest params & payload
  const [capitalUsd, setCapitalUsd] = useState<number>(2500);
  const [timeframe, setTimeframe] = useState<"hour" | "day">("hour");
  const [feeTierBps, setFeeTierBps] = useState<number>(25);
  const [rangeMultiplier, setRangeMultiplier] = useState<number>(1);
  const defaultKey = `${initialPool || DEFAULT_POOL_ADDRESS}:hour:2500:25:1`;
  const [backtestData, setBacktestData] = useState<BacktestPayload | null>(
    initialBacktest ?? null
  );
  const [loadedBacktestKey, setLoadedBacktestKey] = useState<string>(
    initialBacktest ? defaultKey : ""
  );
  const [backtestError, setBacktestError] = useState<string | null>(null);
  const [showFormula, setShowFormula] = useState(false);

  // Wallet audit state
  const [walletInputOverride, setWalletInputOverride] = useState<string | null>(
    initialWallet || null
  );
  const walletInput =
    walletInputOverride ?? publicKey?.toBase58() ?? PRESET_WALLET;
  const [walletData, setWalletData] = useState<{
    audit: WalletAuditResult;
    provenance: ProvenanceInfo;
  } | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // RWA state
  const [rwaData, setRwaData] = useState<{
    rwas: RwaMarketItem[];
    solanaRwaPools: PoolSummary[];
    solanaRwaSpreads: RwaSolanaSpreadItem[];
    provenance: ProvenanceInfo;
  } | null>(null);
  const [rwaLoading, setRwaLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const backtestKey = `${selectedPoolAddress}:${timeframe}:${capitalUsd}:${feeTierBps}:${rangeMultiplier}`;
  const backtestLoading = !backtestData || loadedBacktestKey !== backtestKey;

  const loadPools = useCallback(
    async (cat: PoolCategory, query?: string) => {
      setPoolsLoading(true);
      setPoolsError(null);
      try {
        const qs = new URLSearchParams({ category: cat });
        if (query) qs.set("query", query);
        const res = await fetch(`/api/pools?${qs.toString()}`);
        if (!res.ok) throw new Error(`Pool feed returned HTTP ${res.status}`);
        const json = (await res.json()) as {
          pools: PoolSummary[];
          provenance: ProvenanceInfo;
        };
        setPools(json.pools || []);
      } catch (err) {
        setPoolsError(
          err instanceof Error ? err.message : "Failed to load Solana pools."
        );
      } finally {
        setPoolsLoading(false);
      }
    },
    []
  );

  const loadWalletAudit = useCallback(async (addr: string, demo = false) => {
    setWalletLoading(true);
    setWalletError(null);
    try {
      const qs = new URLSearchParams({ address: addr.trim() });
      if (demo) qs.set("demo", "1");
      const res = await fetch(`/api/wallet?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setWalletError(json.error || "Failed to audit Solana wallet");
      } else {
        setWalletData(json);
        if (demo && json.audit?.walletAddress) {
          setWalletInputOverride(json.audit.walletAddress);
        }
      }
    } catch {
      setWalletError("Network error while loading wallet audit.");
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const loadRwas = useCallback(async () => {
    setRwaLoading(true);
    try {
      const res = await fetch("/api/rwas");
      const json = await res.json();
      setRwaData(json);
    } finally {
      setRwaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialPools && initialPools.length > 0) return;
    let cancelled = false;
    fetch("/api/pools?category=trending")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: { pools: PoolSummary[]; provenance: ProvenanceInfo }) => {
        if (!cancelled) {
          setPools(json.pools || []);
          setPoolsError(null);
          setPoolsLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPoolsError(
            err instanceof Error ? err.message : "Unable to load pools."
          );
          setPoolsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialPools]);

  useEffect(() => {
    if (loadedBacktestKey === backtestKey && backtestData) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const limit = timeframe === "hour" ? 72 : 30;
      const qs = new URLSearchParams({
        pool: selectedPoolAddress,
        timeframe,
        limit: String(limit),
        capital: String(capitalUsd),
        feeBps: String(feeTierBps),
        range: String(rangeMultiplier),
      });
      fetch(`/api/backtest?${qs.toString()}`, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((json: BacktestPayload) => {
          if (!cancelled) {
            setBacktestData(json);
            setBacktestError(null);
            setLoadedBacktestKey(backtestKey);
          }
        })
        .catch((err) => {
          if (!cancelled && !(err instanceof DOMException && err.name === "AbortError")) {
            setBacktestError(
              err instanceof Error ? err.message : "Failed to run backtest."
            );
            setLoadedBacktestKey(backtestKey);
          }
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    selectedPoolAddress,
    timeframe,
    capitalUsd,
    feeTierBps,
    rangeMultiplier,
    backtestKey,
    loadedBacktestKey,
    backtestData,
  ]);

  useEffect(() => {
    if (initialTab !== "wallet") return;
    let cancelled = false;
    fetch(`/api/wallet?address=${encodeURIComponent(walletInput)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && !json.error) setWalletData(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialTab, walletInput]);

  useEffect(() => {
    if (initialTab !== "rwa") return;
    let cancelled = false;
    fetch("/api/rwas")
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled) setRwaData(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialTab]);

  function syncUrl(tab: TabId, poolAddr?: string) {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (tab === "backtest") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    if (poolAddr) url.searchParams.set("pool", poolAddr);
    window.history.replaceState({}, "", url.toString());
  }

  function openTab(tab: TabId) {
    setActiveTab(tab);
    syncUrl(tab);
    if (tab === "wallet" && !walletData && !walletLoading) {
      void loadWalletAudit(walletInput, walletInput === PRESET_WALLET);
    }
    if (tab === "rwa" && !rwaData && !rwaLoading) {
      void loadRwas();
    }
  }

  function handlePoolSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setPoolCategory("trending");
      loadPools("trending");
      return;
    }
    setPoolCategory("search");
    loadPools("search", searchQuery.trim());
  }

  function jumpToPoolBacktest(poolAddr: string) {
    setSelectedPoolAddress(poolAddr);
    setActiveTab("backtest");
    syncUrl("backtest", poolAddr);
  }

  const activeProvenance =
    activeTab === "backtest"
      ? backtestData?.provenance
      : activeTab === "wallet"
      ? walletData?.provenance
      : rwaData?.provenance;

  const bt = backtestData?.backtest;
  const activePool = backtestData?.pool;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#192431] bg-[#070b0f]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <TailScopeLogo />

          <div className="flex items-center gap-2.5">
            {activeProvenance && (
              <div
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d131a] border border-[#1b2735] text-[11px] font-mono text-slate-300"
                title={activeProvenance.endpoints.join("\n")}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    activeProvenance.mode === "live-pro"
                      ? "bg-emerald-400"
                      : activeProvenance.mode === "live-demo"
                      ? "bg-sky-400"
                      : "bg-amber-400"
                  }`}
                />
                <span>
                  {activeProvenance.mode === "live-pro"
                    ? "CoinGecko Analyst Live"
                    : activeProvenance.mode === "live-demo"
                    ? "CoinGecko Demo Live"
                    : "Cached Fallback"}
                </span>
                {activeProvenance.cacheHit && (
                  <span className="text-slate-500">(cached)</span>
                )}
              </div>
            )}

            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d131a] hover:bg-[#131b24] border border-[#1b2735] text-xs text-slate-300 transition"
            >
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              <span>Powered by CoinGecko</span>
            </a>

            <div
              className="hidden xl:flex items-center px-2.5 py-1.5 rounded-lg bg-emerald-500/8 border border-emerald-500/20 text-[11px] text-emerald-300"
              title="All pool backtests, token audits, and wallet analytics work read-only without connecting a wallet."
            >
              Wallet Optional
            </div>

            <WalletMultiButton />
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-[#121b25]">
          <button
            type="button"
            onClick={() => openTab("backtest")}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === "backtest"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            1. LP Backtester &amp; Pool Risk
          </button>

          <button
            type="button"
            onClick={() => openTab("wallet")}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === "wallet"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Wallet className="w-4 h-4" />
            2. Wallet Execution &amp; Slippage Audit
          </button>

          <button
            type="button"
            onClick={() => openTab("rwa")}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === "rwa"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Coins className="w-4 h-4" />
            3. Tokenized Assets (RWA) &amp; Long-Tail Pairs
          </button>

          <button
            type="button"
            onClick={() => openTab("guide")}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === "guide"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            4. How to Use
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {/* 1-Sentence Plain-English Value Proposition */}
        <div className="mb-5 rounded-xl border border-[#1b2735] bg-[#0b1118] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            <span className="font-semibold text-emerald-300">
              Headline APRs on Solana pools lie.
            </span>{" "}
            TailScope shows your real LP return after Impermanent Loss, audits wallet swap execution, and sizes safe order caps before you commit capital.
          </p>
          <button
            type="button"
            onClick={() => openTab("guide")}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121c27] hover:bg-[#192736] border border-[#243445] text-xs font-medium text-slate-200 transition"
          >
            <HelpCircle className="w-3.5 h-3.5 text-emerald-400" />
            How It Works &amp; Methodology
          </button>
        </div>

        {activeProvenance?.mode === "fallback" && (
          <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Demo Fallback Data Active:</strong> Live CoinGecko upstream is temporarily unreachable ({activeProvenance.note || "network error"}). Numbers shown below are synthetic fallback data, not live market quotes.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadPools(poolCategory, searchQuery || undefined);
                setLoadedBacktestKey("");
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-mono text-amber-100"
            >
              <RefreshCw className="w-3 h-3" /> Retry Live API
            </button>
          </div>
        )}
        {backtestError && (
          <div className="mb-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-200">
            <span>{backtestError}</span>
            <button
              type="button"
              onClick={() => setLoadedBacktestKey("")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 font-mono"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          </div>
        )}
        {activeTab === "backtest" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Pool Discovery */}
            <aside className="lg:col-span-4 xl:col-span-3 rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">
                  Solana Long-Tail Explorer
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  {pools.length} pools
                </span>
              </div>

              <form onSubmit={handlePoolSearch} className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search token, NVDAx..."
                    className="w-full bg-[#070b0f] border border-[#1e2c3b] rounded-lg pl-8 pr-7 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setPoolCategory("trending");
                        loadPools("trending");
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-2.5 py-2 rounded-lg bg-[#14202b] hover:bg-[#1b2b3a] border border-[#243445] text-xs font-medium text-slate-200 transition"
                >
                  Go
                </button>
              </form>

              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                {(
                  [
                    { id: "trending", label: "Trending" },
                    { id: "rwa", label: "RWA Pairs" },
                    { id: "new", label: "New Pools" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPoolCategory(tab.id);
                      loadPools(tab.id);
                    }}
                    className={`py-1.5 px-2 rounded-md border transition ${
                      poolCategory === tab.id
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold"
                        : "bg-[#090e14] border-[#1a2634] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 max-h-[620px] overflow-y-auto pr-1">
                {poolsLoading ? (
                  <div className="text-xs text-slate-400 py-8 text-center font-mono">
                    Loading Solana pools...
                  </div>
                ) : poolsError ? (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-2 text-center">
                    <div>{poolsError}</div>
                    <button
                      type="button"
                      onClick={() => void loadPools(poolCategory, searchQuery || undefined)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 font-mono"
                    >
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  </div>
                ) : pools.length === 0 ? (
                  <div className="text-xs text-slate-400 py-8 text-center">
                    No matching Solana pools found.
                  </div>
                ) : (
                  pools.map((pool) => {
                    const selected = pool.address === selectedPoolAddress;
                    return (
                      <button
                        key={pool.id}
                        type="button"
                        onClick={() => setSelectedPoolAddress(pool.address)}
                        className={`w-full text-left rounded-lg p-2.5 border transition ${
                          selected
                            ? "bg-emerald-500/10 border-emerald-500/40"
                            : "bg-[#090e14] border-[#16202b] hover:border-[#293a4d]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-slate-100 truncate">
                            {pool.name}
                          </span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              pool.priceChange24hPct >= 0
                                ? "text-emerald-400"
                                : "text-rose-400"
                            }`}
                          >
                            {formatPct(pool.priceChange24hPct)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                          <span className="uppercase text-slate-500">{pool.dex}</span>
                          <span>TVL {formatUsd(pool.reserveUsd, true)}</span>
                          <span>Vol {formatUsd(pool.volume24hUsd, true)}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Main Column: Backtester + Security + Sizing */}
            <section className="lg:col-span-8 xl:col-span-9 space-y-5">
              {/* Controls Bar */}
              <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-lg font-bold text-white">
                        {activePool?.name || "Loading Pool..."}
                      </h1>
                      {activePool && (
                        <span className="px-2 py-0.5 rounded bg-[#141e29] border border-[#223244] text-[11px] font-mono uppercase text-slate-300">
                          {activePool.dex}
                        </span>
                      )}
                      {activePool && (
                        <span className="text-xs font-mono text-slate-400">
                          {shortAddress(activePool.address, 5)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Historical LP Backtest: Fees vs. Impermanent Loss using CoinGecko pool OHLCV &amp; constant-product / CLMM [Pa, Pb] math.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {bt && activePool && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsv(
                              `tailscope-lp-${activePool.baseTokenSymbol}-${timeframe}.csv`,
                              [
                                "DateUTC",
                                "PriceUSD",
                                "CandleVolumeUSD",
                                "HodlValueUSD",
                                "LpWithoutFeesUSD",
                                "CumulativeFeesUSD",
                                "NetLpValueUSD",
                                "ImpermanentLossPct",
                                "InRange",
                              ],
                              bt.timeline.map((p) => [
                                p.dateLabel,
                                p.price,
                                p.volumeUsd,
                                p.hodlValueUsd.toFixed(2),
                                p.lpValueWithoutFeesUsd.toFixed(2),
                                p.cumulativeFeesUsd.toFixed(2),
                                p.netLpValueUsd.toFixed(2),
                                p.impermanentLossPct.toFixed(4),
                                p.inRange ? "YES" : "NO",
                              ])
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090e14] border border-[#1e2c3b] text-xs text-slate-300 hover:border-emerald-500/40 transition"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-400" />
                          Export CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/?pool=${activePool.address}`;
                            navigator.clipboard?.writeText(url);
                            setCopiedLink(true);
                            setTimeout(() => setCopiedLink(false), 2000);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090e14] border border-[#1e2c3b] text-xs text-slate-300 hover:border-emerald-500/40 transition"
                        >
                          <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                          {copiedLink ? "Link Copied" : "Share Pool"}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowFormula((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090e14] border border-[#1e2c3b] text-xs text-slate-300 hover:border-emerald-500/40 transition"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                      {showFormula ? "Hide Formula & Endpoints" : "How It's Calculated"}
                    </button>
                  </div>
                </div>

                {showFormula && (
                  <div className="rounded-lg bg-[#070b0f] border border-[#1c2836] p-3 text-xs space-y-1.5 font-mono text-slate-300">
                    <div>
                      <span className="text-emerald-400">Full-Range x*y=k:</span>{" "}
                      IL(r) = (2 * sqrt(r) / (1 + r)) - 1, where r = Close_t / Entry_0
                    </div>
                    <div>
                      <span className="text-emerald-400">CLMM [Pa, Pb] Inventory:</span>{" "}
                      V(r) = L*(1/sqrt(r_c) - 1/sqrt(r_b))*r + L*(sqrt(r_c) - sqrt(r_a)) clamped to [Pa, Pb]
                    </div>
                    <div>
                      <span className="text-emerald-400">Est. Fee Scenario:</span>{" "}
                      Fee_t = CandleVolUSD * (FeeBps / 10,000) * (Capital / ReserveUSD) * ScenarioMult (0 when out-of-range; tick-level liquidity distribution not in OHLCV)
                    </div>
                    <div>
                      <span className="text-emerald-400">Est. AMM Price Impact:</span>{" "}
                      Impact = OrderUSD / ((ReserveUSD / 2) + OrderUSD)
                    </div>
                    {backtestData?.provenance && (
                      <div className="text-slate-400 pt-1">
                        Endpoints queried: {backtestData.provenance.endpoints.join(" · ")}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">
                      LP Capital (USD)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={1000000}
                      value={capitalUsd}
                      onChange={(e) =>
                        setCapitalUsd(Math.max(100, Number(e.target.value) || 1000))
                      }
                      className="w-full bg-[#070b0f] border border-[#1e2c3b] rounded-lg px-3 py-2 font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">
                      Backtest Window
                    </label>
                    <select
                      value={timeframe}
                      onChange={(e) =>
                        setTimeframe(e.target.value === "day" ? "day" : "hour")
                      }
                      className="w-full bg-[#070b0f] border border-[#1e2c3b] rounded-lg px-3 py-2 font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="hour">72 Hours (Hourly)</option>
                      <option value="day">30 Days (Daily)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">
                      Assumed Pool Fee Tier
                    </label>
                    <select
                      value={feeTierBps}
                      onChange={(e) => setFeeTierBps(Number(e.target.value))}
                      className="w-full bg-[#070b0f] border border-[#1e2c3b] rounded-lg px-3 py-2 font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value={10}>0.10% (10 bps · Tight)</option>
                      <option value={20}>0.20% (20 bps · Dynamic/Meteora)</option>
                      <option value={25}>0.25% (25 bps · Standard AMM)</option>
                      <option value={30}>0.30% (30 bps · Standard CLMM)</option>
                      <option value={100}>1.00% (100 bps · Long-Tail)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">
                      Liquidity Range Mode
                    </label>
                    <select
                      value={rangeMultiplier}
                      onChange={(e) => setRangeMultiplier(Number(e.target.value))}
                      className="w-full bg-[#070b0f] border border-[#1e2c3b] rounded-lg px-3 py-2 font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value={1}>Full Range (x*y=k)</option>
                      <option value={2}>2x Est. CLMM Scenario (±50%)</option>
                      <option value={4}>4x Est. CLMM Scenario (±20%)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* KPI Cards */}
              {backtestLoading || !bt ? (
                <div className="h-44 rounded-xl border border-[#1b2735] bg-[#0d131a] flex items-center justify-center text-xs font-mono text-slate-400">
                  Running historical OHLCV LP simulation...
                </div>
              ) : (
                <>
                  {/* 5-Second Verdict Strip */}
                  {(() => {
                    const netVsHodlPct =
                      bt.finalHodlUsd > 0
                        ? ((bt.finalLpUsd - bt.finalHodlUsd) / bt.finalHodlUsd) * 100
                        : 0;
                    const beatHodl = bt.netVsHodlUsd >= 0;
                    return (
                      <div
                        className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono ${
                          beatHodl
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                            : "border-rose-500/35 bg-rose-500/10 text-rose-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold uppercase tracking-wide text-[10px] ${
                              beatHodl
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-rose-500/20 text-rose-300"
                            }`}
                          >
                            Verdict
                          </span>
                          <span className="font-semibold text-slate-100">
                            Net LP vs HODL: {netVsHodlPct >= 0 ? "+" : ""}
                            {netVsHodlPct.toFixed(2)}% ({beatHodl ? "+" : ""}
                            {formatUsd(bt.netVsHodlUsd)})
                          </span>
                          <span className="text-slate-400">
                            · {beatHodl ? "Fees covered IL" : "IL drag exceeded modeled fees"}
                          </span>
                        </div>
                        <span className="text-slate-300 tabular-nums">
                          Safe &le;1% Order: {formatUsd(bt.safeMaxOrder1PctUsd)}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                      <div className="text-xs text-slate-400">
                        Net LP vs 50/50 HODL
                      </div>
                      <div
                        className={`text-xl font-bold font-mono mt-1 tabular-nums ${
                          bt.netVsHodlUsd >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {bt.netVsHodlUsd >= 0 ? "+" : ""}
                        {formatUsd(bt.netVsHodlUsd)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                        LP {formatUsd(bt.finalLpUsd)} vs HODL {formatUsd(bt.finalHodlUsd)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                      <div className="text-xs text-slate-400">
                        Est. Fee Yield (Modeled)
                      </div>
                      <div className="text-xl font-bold font-mono text-emerald-300 mt-1 tabular-nums">
                        +{formatUsd(bt.cumulativeFeesUsd)}
                      </div>
                      <div
                        className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums"
                        title="Annualized run-rate from the selected backtest window; short 72h volume spikes can overstate long-term APR."
                      >
                        {timeframe === "hour"
                          ? `72h run-rate APR (short window): ${bt.annualizedFeeAprPct.toFixed(1)}%`
                          : `30d annualized APR est.: ${bt.annualizedFeeAprPct.toFixed(1)}%`}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                      <div className="text-xs text-slate-400">
                        Impermanent Loss (IL)
                      </div>
                      <div className="text-xl font-bold font-mono text-amber-300 mt-1 tabular-nums">
                        {formatUsd(bt.impermanentLossUsd)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                        {formatPct(bt.impermanentLossPct)} · Token{" "}
                        {formatPct(bt.priceReturnPct)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                      <div className="text-xs text-slate-400">
                        Max Drawdown &amp; Range
                      </div>
                      <div className="text-xl font-bold font-mono text-rose-300 mt-1 tabular-nums">
                        -{bt.maxDrawdownPct.toFixed(2)}%
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                        In-Range: {bt.inRangeTimePct.toFixed(0)}% of candles
                      </div>
                    </div>
                  </div>

                  {/* Chart */}
                  <LpComparisonChart
                    timeline={bt.timeline}
                    capitalUsd={capitalUsd}
                  />

                  {/* Security & Order Sizing Grid */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    <TokenRiskCard info={backtestData.tokenSecurity} />
                    {activePool && <OrderImpactSimulator pool={activePool} />}
                  </div>

                  {/* Multi-Pool LP Venue Comparison */}
                  {backtestData.siblingPools &&
                    backtestData.siblingPools.length > 0 && (
                      <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                            <Layers className="w-3.5 h-3.5 text-emerald-400" />
                            Top Solana LP Venues for{" "}
                            {activePool?.baseTokenSymbol || "Token"} (Raydium · Orca · Meteora)
                          </h3>
                          <span className="text-[11px] font-mono text-slate-500">
                            At {feeTierBps} bps fee assumption
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs font-mono text-left">
                            <thead>
                              <tr className="text-slate-400 border-b border-[#192431]">
                                <th className="py-2 pr-3">Pool</th>
                                <th className="py-2 pr-3">DEX</th>
                                <th className="py-2 pr-3 text-right">Reserve TVL</th>
                                <th className="py-2 pr-3 text-right">24h Volume</th>
                                <th className="py-2 pr-3 text-right">Est. 24h Fee APR</th>
                                <th className="py-2 pr-3 text-right">Max &le;1% Order</th>
                                <th className="py-2 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#131d28]">
                              {backtestData.siblingPools.map((sp) => (
                                <tr
                                  key={sp.address}
                                  className={`hover:bg-[#101821] ${
                                    sp.address === selectedPoolAddress
                                      ? "bg-emerald-500/5"
                                      : ""
                                  }`}
                                >
                                  <td className="py-2 pr-3 font-semibold text-slate-200">
                                    {sp.name}
                                  </td>
                                  <td className="py-2 pr-3 uppercase text-slate-400">
                                    {sp.dex}
                                  </td>
                                  <td className="py-2 pr-3 text-right text-slate-200 tabular-nums">
                                    {formatUsd(sp.reserveUsd, true)}
                                  </td>
                                  <td className="py-2 pr-3 text-right text-slate-300 tabular-nums">
                                    {formatUsd(sp.volume24hUsd, true)}
                                  </td>
                                  <td className="py-2 pr-3 text-right text-emerald-400 tabular-nums">
                                    {sp.est24hFeeAprPct.toFixed(1)}%
                                  </td>
                                  <td className="py-2 pr-3 text-right text-slate-300 tabular-nums">
                                    {formatUsd(sp.safeMax1PctUsd)}
                                  </td>
                                  <td className="py-2 text-right">
                                    {sp.address === selectedPoolAddress ? (
                                      <span className="text-emerald-400">Active</span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedPoolAddress(sp.address)
                                        }
                                        className="text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                                      >
                                        Simulate <ArrowRight className="w-3 h-3" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                  {/* Recent Trades Feed */}
                  <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5 text-emerald-400" />
                        Live Onchain Pool Trades (Click Trader to Audit Wallet)
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500">
                        Latest {Math.min(12, backtestData.trades.length)} swaps
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono text-left">
                        <thead>
                          <tr className="text-slate-400 border-b border-[#192431]">
                            <th className="py-2 pr-3">Side</th>
                            <th className="py-2 pr-3">Volume USD</th>
                            <th className="py-2 pr-3">Trader Wallet</th>
                            <th className="py-2 pr-3">Time</th>
                            <th className="py-2 text-right">Audit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#131d28]">
                          {backtestData.trades.slice(0, 12).map((t) => (
                            <tr key={t.txHash} className="hover:bg-[#101821]">
                              <td className="py-2 pr-3">
                                <span
                                  className={`px-1.5 py-0.5 rounded uppercase text-[10px] ${
                                    t.kind === "buy"
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-rose-500/15 text-rose-300"
                                  }`}
                                >
                                  {t.kind}
                                </span>
                              </td>
                              <td className="py-2 pr-3 text-slate-200 tabular-nums">
                                {formatUsd(t.volumeUsd)}
                              </td>
                              <td className="py-2 pr-3 text-slate-300">
                                {shortAddress(t.traderAddress, 5)}
                              </td>
                              <td className="py-2 pr-3 text-slate-400">
                                {new Date(t.timestamp).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                })}
                              </td>
                              <td className="py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWalletInputOverride(t.traderAddress);
                                    setActiveTab("wallet");
                                    loadWalletAudit(t.traderAddress);
                                  }}
                                  className="text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                                >
                                  Audit <ArrowRight className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {activeTab === "wallet" && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  Solana Wallet Execution Quality &amp; 1h OHLCV Deviation Auditor
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Benchmarks executed DEX swaps against the nearest CoinGecko hourly pool OHLCV close as an estimated execution deviation metric (not tick-level quote slippage).
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadWalletAudit(walletInput);
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={walletInput}
                  onChange={(e) => setWalletInputOverride(e.target.value)}
                  placeholder="Enter Solana wallet address..."
                  className="w-full sm:w-80 bg-[#070b0f] border border-[#1e2c3b] rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04130c] font-semibold text-xs transition"
                >
                  Audit Wallet
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWalletInputOverride(PRESET_WALLET);
                    loadWalletAudit(PRESET_WALLET, true);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#090e14] border border-[#1e2c3b] hover:border-emerald-500/40 text-xs font-mono text-slate-300"
                >
                  Demo Active Trader
                </button>
              </form>
            </div>

            {walletError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
                {walletError}
              </div>
            )}

            {walletLoading || !walletData ? (
              <div className="h-56 rounded-xl border border-[#1b2735] bg-[#0d131a] flex items-center justify-center text-xs font-mono text-slate-400">
                Fetching wallet trades, PnL, balances &amp; pool OHLCV benchmarks...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <div className="text-xs text-slate-400">Execution Grade</div>
                    <div
                      className={`text-3xl font-black font-mono mt-1 ${
                        walletData.audit.executionGrade === "N/A"
                          ? "text-slate-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {walletData.audit.executionGrade}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      {walletData.audit.executionGrade === "N/A" ||
                      walletData.audit.averageSlippageBps === null
                        ? "N/A – Insufficient Data"
                        : `Avg delta: ${walletData.audit.averageSlippageBps} bps (${walletData.audit.benchmarkedTradeCount} swaps)`}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4"
                    title="Estimated USD deviation from the hourly reference (CoinGecko pool OHLCV close)"
                  >
                    <div className="text-xs text-slate-400">
                      Est. USD Deviation (1h Ref)
                    </div>
                    <div className="text-xl font-bold font-mono text-amber-300 mt-1 tabular-nums">
                      -{formatUsd(walletData.audit.totalEstimatedDragUsd)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                      On {formatUsd(walletData.audit.totalAuditedVolumeUsd, true)} vol
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <div className="text-xs text-slate-400">
                      Realized PnL (Solana)
                    </div>
                    <div
                      className={`text-xl font-bold font-mono mt-1 tabular-nums ${
                        walletData.audit.totalRealizedPnlUsd >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      {formatUsd(walletData.audit.totalRealizedPnlUsd, true)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      {walletData.audit.totalTokensTraded.toLocaleString("en-US")}{" "}
                      tokens traded
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <div className="text-xs text-slate-400">
                      Current Holdings
                    </div>
                    <div className="text-xl font-bold font-mono text-slate-100 mt-1 tabular-nums">
                      {formatUsd(walletData.audit.totalHoldingsUsd)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      {walletData.audit.holdingsCount} assets held
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <div className="text-xs text-slate-400">Swaps Audited</div>
                    <div className="text-xl font-bold font-mono text-sky-300 mt-1 tabular-nums">
                      {walletData.audit.auditedTradeCount}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      7-day onchain window
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  {/* Top Token PnLs */}
                  <div className="xl:col-span-5 rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <h3 className="text-xs font-semibold text-slate-200 mb-3">
                      Top Realized PnL by Token (incl. RWAs)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="text-slate-400 border-b border-[#192431] text-left">
                            <th className="py-2 pr-2">Token</th>
                            <th className="py-2 pr-2 text-right">Buys/Sells</th>
                            <th className="py-2 text-right">Realized PnL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#131d28]">
                          {walletData.audit.topTokenPnls.map((tok) => (
                            <tr key={tok.address}>
                              <td className="py-2 pr-2">
                                <div className="font-semibold text-slate-100">
                                  {tok.symbol}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
                                  {tok.name}
                                </div>
                              </td>
                              <td className="py-2 pr-2 text-right text-slate-400 tabular-nums">
                                {tok.buyCount} / {tok.sellCount}
                              </td>
                              <td
                                className={`py-2 text-right tabular-nums font-semibold ${
                                  tok.realizedPnlUsd >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-400"
                                }`}
                              >
                                {formatUsd(tok.realizedPnlUsd, true)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Trade Execution Benchmark Table */}
                  <div className="xl:col-span-7 rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold text-slate-200">
                        Swap-by-Swap OHLCV Benchmark Audit
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            `tailscope-wallet-audit-${shortAddress(
                              walletData.audit.walletAddress,
                              4
                            )}.csv`,
                            [
                              "Timestamp",
                              "DEX",
                              "Side",
                              "VolumeUSD",
                              "ExecutedPriceUSD",
                              "BenchmarkOhlcvUSD",
                              "SlippageBps",
                              "EstimatedDragUSD",
                              "TxHash",
                            ],
                            walletData.audit.trades.map((tr) => [
                              tr.timestamp,
                              tr.poolDex,
                              tr.kind,
                              tr.volumeUsd.toFixed(2),
                              tr.executedPriceUsd,
                              tr.benchmarkPriceUsd ?? "",
                              tr.executionSlippageBps ?? "",
                              tr.estimatedDragUsd.toFixed(2),
                              tr.txHash,
                            ])
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090e14] border border-[#1e2c3b] text-[11px] font-mono text-slate-300 hover:border-emerald-500/40 transition"
                      >
                        <Download className="w-3 h-3 text-emerald-400" />
                        Export Audit CSV
                      </button>
                    </div>
                    <div className="overflow-x-auto max-h-[420px]">
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="text-slate-400 border-b border-[#192431] text-left">
                            <th className="py-2 pr-2">DEX</th>
                            <th className="py-2 pr-2">Side</th>
                            <th className="py-2 pr-2 text-right">Size</th>
                            <th className="py-2 pr-2 text-right">Exec Price</th>
                            <th className="py-2 pr-2 text-right">OHLCV Bench</th>
                            <th className="py-2 pr-3 text-right">Est. Dev (1h)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#131d28]">
                          {walletData.audit.trades.map((tr) => (
                            <tr key={tr.id} className="hover:bg-[#101821]">
                              <td className="py-2 pr-2 uppercase text-slate-400">
                                {tr.poolDex}
                              </td>
                              <td className="py-2 pr-2">
                                <span
                                  className={`px-1.5 py-0.5 rounded uppercase text-[10px] ${
                                    tr.kind === "buy"
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-rose-500/15 text-rose-300"
                                  }`}
                                >
                                  {tr.kind}
                                </span>
                              </td>
                              <td className="py-2 pr-2 text-right text-slate-200 tabular-nums">
                                {formatUsd(tr.volumeUsd)}
                              </td>
                              <td className="py-2 pr-2 text-right text-slate-300 tabular-nums">
                                {formatUsd(tr.executedPriceUsd)}
                              </td>
                              <td className="py-2 pr-2 text-right text-slate-400 tabular-nums">
                                {tr.benchmarkPriceUsd
                                  ? formatUsd(tr.benchmarkPriceUsd)
                                  : "—"}
                              </td>
                              <td className="py-2 pr-3 text-right tabular-nums">
                                {tr.executionSlippageBps !== null ? (
                                  <span
                                    className={
                                      tr.executionSlippageBps >= 0
                                        ? "text-emerald-400"
                                        : "text-amber-300"
                                    }
                                  >
                                    {tr.executionSlippageBps > 0 ? "+" : ""}
                                    {tr.executionSlippageBps} bps
                                  </span>
                                ) : (
                                  <span className="text-slate-500">N/A</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "rwa" && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
              <h1 className="text-lg font-bold text-white">
                Tokenized Stocks, Commodities &amp; Solana RWA Liquidity Matrix
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Live CoinGecko <code className="text-emerald-300">/rwas/markets</code> benchmarks alongside Solana DEX pools paired with tokenized stocks (<code className="text-emerald-300">rwa_stock</code> megafilter).
              </p>
            </div>

            {rwaLoading || !rwaData ? (
              <div className="h-52 rounded-xl border border-[#1b2735] bg-[#0d131a] flex items-center justify-center text-xs font-mono text-slate-400">
                Loading tokenized RWA markets &amp; Solana DEX pairs...
              </div>
            ) : (
              <>
                {rwaData.solanaRwaSpreads &&
                  rwaData.solanaRwaSpreads.length > 0 && (
                    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xs font-semibold text-slate-200">
                          Solana RWA Onchain Price vs. CoinGecko Global Benchmark (Basis / Premium Tracker)
                        </h2>
                        <span className="text-[11px] font-mono text-slate-500">
                          Live /onchain/simple/networks/solana/token_price
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {rwaData.solanaRwaSpreads.map((sp) => (
                          <div
                            key={sp.solanaMint}
                            className="rounded-lg bg-[#090e14] border border-[#18222e] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-sm text-white">
                                {sp.solanaSymbol}
                              </span>
                              <span
                                className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                                  Math.abs(sp.premiumBps) <= 50
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-amber-500/15 text-amber-300"
                                }`}
                              >
                                {sp.premiumBps > 0 ? "+" : ""}
                                {sp.premiumBps} bps
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {sp.assetName}
                            </div>
                            <div className="flex justify-between text-xs font-mono pt-1 tabular-nums">
                              <span className="text-slate-400">Solana DEX</span>
                              <span className="text-slate-100">
                                {formatUsd(sp.solanaPoolPriceUsd)}
                              </span>
                            </div>
                            <div className="flex justify-between text-xs font-mono tabular-nums">
                              <span className="text-slate-400">Global RWA</span>
                              <span className="text-slate-300">
                                {formatUsd(sp.globalBenchmarkUsd)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-7 rounded-xl border border-[#1b2735] bg-[#0d131a] p-4">
                  <h2 className="text-xs font-semibold text-slate-200 mb-3">
                    Global Tokenized RWA Benchmarks (24h Range Spread)
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="text-slate-400 border-b border-[#192431] text-left">
                          <th className="py-2 pr-2">Asset</th>
                          <th className="py-2 pr-2">Type</th>
                          <th className="py-2 pr-2 text-right">Price</th>
                          <th className="py-2 pr-2 text-right">24h %</th>
                          <th className="py-2 pr-2 text-right">24h Spread</th>
                          <th className="py-2 text-right">Market Cap</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#131d28]">
                        {rwaData.rwas.map((r) => (
                          <tr key={r.id} className="hover:bg-[#101821]">
                            <td className="py-2.5 pr-2">
                              <div className="font-semibold text-slate-100">
                                {r.name}{" "}
                                <span className="text-slate-400">
                                  ({r.symbol})
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-2 uppercase text-slate-400">
                              {r.assetType}
                            </td>
                            <td className="py-2.5 pr-2 text-right text-slate-100 tabular-nums">
                              {formatUsd(r.currentPrice)}
                            </td>
                            <td
                              className={`py-2.5 pr-2 text-right tabular-nums ${
                                r.priceChange24hPct >= 0
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {formatPct(r.priceChange24hPct)}
                            </td>
                            <td className="py-2.5 pr-2 text-right text-amber-300 tabular-nums">
                              {r.intradaySpreadPct.toFixed(2)}%
                            </td>
                            <td className="py-2.5 text-right text-slate-300 tabular-nums">
                              {formatUsd(r.marketCap, true)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="xl:col-span-5 rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 space-y-3">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Solana RWA-Paired Pools (Click to Backtest LP &amp; Impact)
                  </h2>
                  <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                    {rwaData.solanaRwaPools.map((pool) => (
                      <div
                        key={pool.id}
                        className="rounded-lg bg-[#090e14] border border-[#18222e] p-3 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-sm text-white">
                            {pool.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                            {pool.dex.toUpperCase()} · TVL{" "}
                            {formatUsd(pool.reserveUsd, true)} · 24h Vol{" "}
                            {formatUsd(pool.volume24hUsd, true)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => jumpToPoolBacktest(pool.address)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-mono text-emerald-300 transition"
                        >
                          Backtest <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              </>
            )}
          </div>
        )}

        {activeTab === "guide" && (
          <HowToUseTab onNavigateTab={(tab) => openTab(tab)} />
        )}
      </main>

      {/* Footer with required CoinGecko Attribution */}
      <footer className="border-t border-[#15202b] bg-[#06090d] py-4 px-4 sm:px-6 text-xs text-slate-400">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            TailScope · Built on Solana for Long Tail Hackathon (Trading &amp; Financial Markets). Deterministic math; not financial advice.
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
            >
              Data provided by CoinGecko API
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/api/actions/safe-swap"
              target="_blank"
              rel="noreferrer"
              className="text-slate-400 hover:text-slate-200 font-mono"
            >
              Solana Action Spec
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
