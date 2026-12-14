import crypto from "node:crypto";
import {
  computePoolVenueMetrics,
  computeRwaPremiumBps,
  evaluateTradeExecution,
  gradeFromSlippage,
  scoreTokenRisk,
  simulateLpBacktest,
} from "./math";
import type {
  DataMode,
  LpBacktestParams,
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
  WalletTokenPnl,
  WalletTradeItem,
} from "./types";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

function getApiConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  mode: DataMode;
} {
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || "";
  const tier = process.env.COINGECKO_API_TIER?.trim().toLowerCase() || "pro";

  if (apiKey && tier !== "demo") {
    return {
      baseUrl: "https://pro-api.coingecko.com/api/v3",
      headers: {
        "x-cg-pro-api-key": apiKey,
        Accept: "application/json",
      },
      mode: "live-pro",
    };
  }

  if (apiKey && tier === "demo") {
    return {
      baseUrl: "https://api.coingecko.com/api/v3",
      headers: {
        "x-cg-demo-api-key": apiKey,
        Accept: "application/json",
      },
      mode: "live-demo",
    };
  }

  return {
    baseUrl: "https://api.coingecko.com/api/v3",
    headers: { Accept: "application/json" },
    mode: "live-demo",
  };
}

async function fetchCg<T>(
  path: string,
  ttlSeconds = 60
): Promise<{ data: T; mode: DataMode; cacheHit: boolean; endpoint: string }> {
  const { baseUrl, headers, mode } = getApiConfig();
  const rawKey = headers["x-cg-pro-api-key"] || headers["x-cg-demo-api-key"] || "anon";
  const keyScope = crypto.createHash("sha256").update(rawKey).digest("hex").slice(0, 8);
  const cacheKey = `${mode}:${keyScope}:${path}`;
  const now = Date.now();
  const existing = cache.get(cacheKey);
  if (existing && existing.expiresAt > now) {
    return {
      data: existing.value as T,
      mode,
      cacheHit: true,
      endpoint: path,
    };
  }
  if (existing && existing.expiresAt <= now) {
    cache.delete(cacheKey);
  }
  if (cache.size > 250) {
    for (const [k, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(k);
    }
  }

  const url = `${baseUrl}${path}`;
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(8000),
    next: { revalidate: ttlSeconds },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`CoinGecko API ${res.status} on ${path}: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as T;
  cache.set(cacheKey, {
    value: data,
    expiresAt: now + ttlSeconds * 1000,
  });

  return { data, mode, cacheHit: false, endpoint: path };
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  if (typeof v === "string") {
    const n = Number.parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function parsePoolAddressFromRel(relId?: string): string {
  if (!relId) return "";
  const idx = relId.indexOf("_");
  return idx >= 0 ? relId.slice(idx + 1) : relId;
}

interface RawPoolItem {
  id: string;
  attributes: {
    address: string;
    name: string;
    base_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    pool_created_at?: string | null;
    volume_usd?: { h24?: string | null };
    price_change_percentage?: { h24?: string | null };
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
  };
}

function normalizePool(raw: RawPoolItem, isRwaPair = false): PoolSummary {
  const name = raw.attributes.name || "Unknown / SOL";
  const parts = name.split("/").map((s) => s.trim());
  return {
    id: raw.id,
    address: raw.attributes.address,
    name,
    dex: raw.relationships?.dex?.data?.id || "solana-dex",
    baseTokenAddress: parsePoolAddressFromRel(raw.relationships?.base_token?.data?.id),
    baseTokenSymbol: parts[0] || "TOKEN",
    quoteTokenAddress: parsePoolAddressFromRel(raw.relationships?.quote_token?.data?.id),
    quoteTokenSymbol: parts[1] || "SOL",
    basePriceUsd: toNum(raw.attributes.base_token_price_usd, 0),
    reserveUsd: toNum(raw.attributes.reserve_in_usd, 0),
    volume24hUsd: toNum(raw.attributes.volume_usd?.h24, 0),
    priceChange24hPct: toNum(raw.attributes.price_change_percentage?.h24, 0),
    fdvUsd: raw.attributes.fdv_usd ? toNum(raw.attributes.fdv_usd) : null,
    marketCapUsd: raw.attributes.market_cap_usd
      ? toNum(raw.attributes.market_cap_usd)
      : null,
    poolCreatedAt: raw.attributes.pool_created_at || null,
    isRwaPair,
  };
}

export async function getSolanaPools(
  category: "trending" | "rwa" | "new" | "search" = "trending",
  query?: string
): Promise<{ pools: PoolSummary[]; provenance: ProvenanceInfo }> {
  let path = "/onchain/networks/solana/trending_pools?page=1";
  let isRwa = false;

  if (category === "rwa") {
    path =
      "/onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock&sort=h24_volume_usd_desc&page=1";
    isRwa = true;
  } else if (category === "new") {
    path = "/onchain/networks/solana/new_pools?page=1";
  } else if (category === "search" && query?.trim()) {
    path = `/onchain/search/pools?query=${encodeURIComponent(query.trim())}&network=solana&page=1`;
  }

  try {
    const res = await fetchCg<{ data: RawPoolItem[] }>(path, 60);
    const pools = (res.data.data || [])
      .map((item) => normalizePool(item, isRwa))
      .filter((p) => p.address && p.reserveUsd > 0);
    return {
      pools,
      provenance: {
        mode: res.mode,
        endpoints: [path],
        fetchedAt: new Date().toISOString(),
        cacheHit: res.cacheHit,
      },
    };
  } catch (err) {
    // Graceful fallback only if upstream fails (e.g. demo tier megafilter)
    if (category === "rwa") {
      try {
        const searchFallback = await fetchCg<{ data: RawPoolItem[] }>(
          "/onchain/search/pools?query=NVDAx&network=solana&page=1",
          60
        );
        return {
          pools: (searchFallback.data.data || []).map((p) => normalizePool(p, true)),
          provenance: {
            mode: searchFallback.mode,
            endpoints: [path, "/onchain/search/pools?query=NVDAx&network=solana"],
            fetchedAt: new Date().toISOString(),
            cacheHit: searchFallback.cacheHit,
            note: "Megafilter fell back to RWA search.",
          },
        };
      } catch {
        // continue to static fixture
      }
    }
    return {
      pools: FALLBACK_POOLS,
      provenance: {
        mode: "fallback",
        endpoints: [path],
        fetchedAt: new Date().toISOString(),
        cacheHit: false,
        note: err instanceof Error ? err.message : "Upstream unavailable",
      },
    };
  }
}

export async function verifySolanaPoolSnapshot(poolAddress: string): Promise<{
  poolAddress: string;
  poolName: string;
  dex: string;
  reserveUsd: number;
  basePriceUsd: number;
  mode: DataMode;
  verifiedAt: string;
}> {
  const poolPath = `/onchain/networks/solana/pools/${poolAddress}`;
  const res = await fetchCg<{ data: RawPoolItem }>(poolPath, 30);
  const pool = normalizePool(res.data.data);
  if (!pool.address || pool.reserveUsd <= 0) {
    throw new Error("Pool reserve could not be verified on CoinGecko");
  }
  return {
    poolAddress: pool.address,
    poolName: pool.name,
    dex: pool.dex,
    reserveUsd: pool.reserveUsd,
    basePriceUsd: pool.basePriceUsd,
    mode: res.mode,
    verifiedAt: new Date().toISOString(),
  };
}

export async function getPoolDeepAnalysis(params: {
  poolAddress: string;
  timeframe: "hour" | "day";
  limit: number;
  capitalUsd: number;
  feeTierBps: number;
  rangeMultiplier: number;
}): Promise<{
  pool: PoolSummary;
  candles: OhlcvCandle[];
  trades: PoolTrade[];
  siblingPools: SiblingPoolVenue[];
  tokenSecurity: TokenSecurityInfo | null;
  backtest: LpBacktestResult;
  provenance: ProvenanceInfo;
}> {
  const endpoints: string[] = [];
  const poolPath = `/onchain/networks/solana/pools/${params.poolAddress}`;
  const ohlcvPath = `/onchain/networks/solana/pools/${params.poolAddress}/ohlcv/${params.timeframe}?limit=${params.limit}&include_empty_intervals=true`;
  const tradesPath = `/onchain/networks/solana/pools/${params.poolAddress}/trades`;

  try {
    const [poolRes, ohlcvRes, tradesRes] = await Promise.all([
      fetchCg<{ data: RawPoolItem }>(poolPath, 60),
      fetchCg<{
        data: { attributes: { ohlcv_list: number[][] } };
      }>(ohlcvPath, 90),
      fetchCg<{
        data: Array<{
          attributes: {
            tx_hash: string;
            block_timestamp: string;
            kind: "buy" | "sell";
            volume_in_usd: string;
            price_from_in_usd: string;
            price_to_in_usd: string;
            tx_from_address: string;
          };
        }>;
      }>(tradesPath, 30),
    ]);

    endpoints.push(poolPath, ohlcvPath, tradesPath);
    const pool = normalizePool(poolRes.data.data);

    const candles: OhlcvCandle[] = (ohlcvRes.data.data?.attributes?.ohlcv_list || []).map(
      (row) => ({
        timestamp: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volumeUsd: Number(row[5]),
      })
    );

    const trades: PoolTrade[] = (tradesRes.data.data || []).slice(0, 40).map((t) => ({
      txHash: t.attributes.tx_hash,
      timestamp: t.attributes.block_timestamp,
      kind: t.attributes.kind,
      volumeUsd: toNum(t.attributes.volume_in_usd),
      priceFromUsd: toNum(t.attributes.price_from_in_usd),
      priceToUsd: toNum(t.attributes.price_to_in_usd),
      traderAddress: t.attributes.tx_from_address,
    }));

    let tokenSecurity: TokenSecurityInfo | null = null;
    let siblingPools: SiblingPoolVenue[] = [];
    if (pool.baseTokenAddress) {
      const infoPath = `/onchain/networks/solana/tokens/${pool.baseTokenAddress}/info`;
      const siblingPath = `/onchain/networks/solana/tokens/${pool.baseTokenAddress}/pools?page=1`;
      const [infoRes, siblingRes] = await Promise.all([
        fetchCg<{
          data: {
            attributes: {
              address: string;
              symbol: string;
              name: string;
              image_url?: string | null;
              gt_score?: number | null;
              gt_verified?: boolean;
              mint_authority?: string | null;
              freeze_authority?: string | null;
              holders?: {
                distribution_percentage?: {
                  top_10?: string;
                  "11_20"?: string;
                  "21_40"?: string;
                  rest?: string;
                };
              };
            };
          };
        }>(infoPath, 120).catch(() => null),
        fetchCg<{ data: RawPoolItem[] }>(siblingPath, 90).catch(() => null),
      ]);

      if (infoRes) {
        endpoints.push(infoPath);
        const attr = infoRes.data.data.attributes;
        const dist = attr.holders?.distribution_percentage;
        tokenSecurity = scoreTokenRisk({
          address: attr.address || pool.baseTokenAddress,
          symbol: attr.symbol || pool.baseTokenSymbol,
          name: attr.name || pool.baseTokenSymbol,
          imageUrl: attr.image_url || null,
          gtScore: attr.gt_score ?? null,
          gtVerified: Boolean(attr.gt_verified),
          mintAuthority: attr.mint_authority ?? null,
          freezeAuthority: attr.freeze_authority ?? null,
          top10HolderPct: dist?.top_10 !== undefined ? toNum(dist.top_10) : null,
          next10HolderPct: dist?.["11_20"] !== undefined ? toNum(dist["11_20"]) : null,
          next20HolderPct: dist?.["21_40"] !== undefined ? toNum(dist["21_40"]) : null,
          restHolderPct: dist?.rest !== undefined ? toNum(dist.rest) : null,
          reserveUsd: pool.reserveUsd,
        });
      }

      if (siblingRes) {
        endpoints.push(siblingPath);
        siblingPools = (siblingRes.data.data || [])
          .map((item) => normalizePool(item))
          .filter((sp) => sp.reserveUsd > 0)
          .slice(0, 6)
          .map((sp) => {
            const metrics = computePoolVenueMetrics(
              sp.reserveUsd,
              sp.volume24hUsd,
              params.feeTierBps
            );
            return {
              address: sp.address,
              name: sp.name,
              dex: sp.dex,
              reserveUsd: sp.reserveUsd,
              volume24hUsd: sp.volume24hUsd,
              ...metrics,
            };
          });
      }
    }

    const backtestParams: LpBacktestParams = {
      capitalUsd: params.capitalUsd,
      feeTierBps: params.feeTierBps,
      rangeMultiplier: params.rangeMultiplier,
      reserveUsd: pool.reserveUsd,
    };
    const backtest = simulateLpBacktest(candles, backtestParams);

    return {
      pool,
      candles,
      trades,
      siblingPools,
      tokenSecurity,
      backtest,
      provenance: {
        mode: poolRes.mode,
        endpoints,
        fetchedAt: new Date().toISOString(),
        cacheHit: poolRes.cacheHit && ohlcvRes.cacheHit,
      },
    };
  } catch (err) {
    const fallbackCandles = buildFallbackCandles();
    const fallbackPool = FALLBACK_POOLS[0];
    return {
      pool: fallbackPool,
      candles: fallbackCandles,
      trades: [],
      siblingPools: [],
      tokenSecurity: scoreTokenRisk({
        address: fallbackPool.baseTokenAddress,
        symbol: fallbackPool.baseTokenSymbol,
        name: fallbackPool.baseTokenSymbol,
        imageUrl: null,
        gtScore: 82,
        gtVerified: true,
        mintAuthority: "no",
        freezeAuthority: "no",
        top10HolderPct: 21.4,
        next10HolderPct: 11.2,
        next20HolderPct: 12.1,
        restHolderPct: 55.3,
        reserveUsd: fallbackPool.reserveUsd,
      }),
      backtest: simulateLpBacktest(fallbackCandles, {
        capitalUsd: params.capitalUsd,
        feeTierBps: params.feeTierBps,
        rangeMultiplier: params.rangeMultiplier,
        reserveUsd: fallbackPool.reserveUsd,
      }),
      provenance: {
        mode: "fallback",
        endpoints: [poolPath, ohlcvPath, tradesPath],
        fetchedAt: new Date().toISOString(),
        cacheHit: false,
        note: err instanceof Error ? err.message : "Failed loading live pool data",
      },
    };
  }
}

export async function getFreshActiveSolanaTrader(): Promise<string | null> {
  try {
    const { pools } = await getSolanaPools("trending");
    const topPool = pools[0]?.address;
    if (!topPool) return null;
    const tradesRes = await fetchCg<{
      data: Array<{ attributes: { tx_from_address: string } }>;
    }>(`/onchain/networks/solana/pools/${topPool}/trades`, 60);
    return tradesRes.data.data?.[0]?.attributes?.tx_from_address || null;
  } catch {
    return null;
  }
}

export async function getWalletExecutionAudit(
  walletAddress: string
): Promise<{ audit: WalletAuditResult; provenance: ProvenanceInfo }> {
  const tradesPath = `/onchain/networks/solana/wallets/${walletAddress}/trades`;
  const pnlPath = `/onchain/wallets/${walletAddress}/pnl?networks=solana`;
  const balancesPath = `/onchain/wallets/${walletAddress}/balances?networks=solana`;
  const endpoints = [tradesPath, pnlPath, balancesPath];

  try {
    const [tradesRes, pnlRes, balancesRes] = await Promise.all([
      fetchCg<{
        data: Array<{
          id: string;
          attributes: {
            pool_address: string;
            pool_dex: string;
            block_timestamp: string;
            tx_hash: string;
            kind: "buy" | "sell";
            from_token_address: string;
            to_token_address: string;
            from_token_amount: string;
            to_token_amount: string;
            price_from_in_usd: string;
            price_to_in_usd: string;
            volume_in_usd: string;
          };
        }>;
      }>(tradesPath, 45),
      fetchCg<{
        data: {
          attributes: {
            total_realized_pnl_usd?: string;
            total_unrealized_pnl_usd?: string;
            total_tokens?: number;
            token_stats?: Array<{
              address: string;
              symbol: string;
              name: string;
              realized_pnl_usd?: string | null;
              unrealized_pnl_usd?: string | null;
              total_buy_count?: number;
              total_sell_count?: number;
              total_buy_usd?: string;
              total_sell_usd?: string;
            }>;
          };
        };
      }>(pnlPath, 60).catch(() => null),
      fetchCg<{
        data: {
          attributes: {
            total_value_usd?: string;
            total_holdings?: number;
          };
        };
      }>(balancesPath, 60).catch(() => null),
    ]);

    const rawTrades = (tradesRes.data.data || []).slice(0, 35);

    // Fetch OHLCV benchmarks for up to the 3 most active pools in this wallet's recent trades
    const poolCounts = new Map<string, number>();
    for (const t of rawTrades) {
      const pa = t.attributes.pool_address;
      poolCounts.set(pa, (poolCounts.get(pa) || 0) + 1);
    }
    const topPools = [...poolCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([pa]) => pa);

    const poolOhlcvMap = new Map<string, OhlcvCandle[]>();
    await Promise.all(
      topPools.map(async (pa) => {
        const oPath = `/onchain/networks/solana/pools/${pa}/ohlcv/hour?limit=168`;
        try {
          const oRes = await fetchCg<{
            data: { attributes: { ohlcv_list: number[][] } };
          }>(oPath, 120);
          endpoints.push(oPath);
          poolOhlcvMap.set(
            pa,
            (oRes.data.data?.attributes?.ohlcv_list || []).map((row) => ({
              timestamp: Number(row[0]),
              open: Number(row[1]),
              high: Number(row[2]),
              low: Number(row[3]),
              close: Number(row[4]),
              volumeUsd: Number(row[5]),
            }))
          );
        } catch {
          // Skip unavailable OHLCV
        }
      })
    );

    let totalEstimatedDragUsd = 0;
    let totalAuditedVolumeUsd = 0;
    let slippageSumBps = 0;
    let slippageCount = 0;

    const trades: WalletTradeItem[] = rawTrades.map((t) => {
      const a = t.attributes;
      const volumeUsd = toNum(a.volume_in_usd);
      // For buy: user buys `to_token`, executed price is price_to_in_usd (or from_token if sell)
      const executedPriceUsd =
        a.kind === "buy" ? toNum(a.price_to_in_usd) : toNum(a.price_from_in_usd);
      const candles = poolOhlcvMap.get(a.pool_address) || [];
      const tradeTs = Math.floor(new Date(a.block_timestamp).getTime() / 1000);

      let benchmarkPriceUsd: number | null = null;
      if (candles.length > 0 && Number.isFinite(tradeTs)) {
        let bestDiff = Number.POSITIVE_INFINITY;
        for (const c of candles) {
          const diff = Math.abs(c.timestamp - tradeTs);
          if (diff < bestDiff) {
            bestDiff = diff;
            benchmarkPriceUsd = c.close;
          }
        }
        // Only treat benchmark as valid if within 2 hours and same order of magnitude
        if (
          bestDiff > 7200 ||
          !benchmarkPriceUsd ||
          executedPriceUsd <= 0 ||
          benchmarkPriceUsd / executedPriceUsd > 5 ||
          executedPriceUsd / benchmarkPriceUsd > 5
        ) {
          benchmarkPriceUsd = null;
        }
      }

      const { slippageBps, dragUsd } = evaluateTradeExecution(
        a.kind,
        executedPriceUsd,
        benchmarkPriceUsd,
        volumeUsd
      );

      totalAuditedVolumeUsd += volumeUsd;
      totalEstimatedDragUsd += dragUsd;
      if (slippageBps !== null) {
        slippageSumBps += slippageBps;
        slippageCount += 1;
      }

      return {
        id: t.id,
        poolAddress: a.pool_address,
        poolDex: a.pool_dex,
        timestamp: a.block_timestamp,
        txHash: a.tx_hash,
        kind: a.kind,
        fromTokenAddress: a.from_token_address,
        toTokenAddress: a.to_token_address,
        fromAmount: toNum(a.from_token_amount),
        toAmount: toNum(a.to_token_amount),
        executedPriceUsd,
        volumeUsd,
        benchmarkPriceUsd,
        executionSlippageBps: slippageBps,
        estimatedDragUsd: dragUsd,
      };
    });

    const avgSlippageBps =
      slippageCount > 0 ? Math.round(slippageSumBps / slippageCount) : null;

    const pnlAttrs = pnlRes?.data.data.attributes;
    const balAttrs = balancesRes?.data.data.attributes;
    const topTokenPnls: WalletTokenPnl[] = (pnlAttrs?.token_stats || [])
      .slice(0, 10)
      .map((s) => ({
        address: s.address,
        symbol: s.symbol,
        name: s.name,
        realizedPnlUsd: toNum(s.realized_pnl_usd),
        unrealizedPnlUsd: toNum(s.unrealized_pnl_usd),
        buyCount: s.total_buy_count || 0,
        sellCount: s.total_sell_count || 0,
        totalBuyUsd: toNum(s.total_buy_usd),
        totalSellUsd: toNum(s.total_sell_usd),
      }));

    return {
      audit: {
        walletAddress,
        totalRealizedPnlUsd: toNum(pnlAttrs?.total_realized_pnl_usd),
        totalUnrealizedPnlUsd: toNum(pnlAttrs?.total_unrealized_pnl_usd),
        totalTokensTraded: pnlAttrs?.total_tokens || topTokenPnls.length,
        auditedTradeCount: trades.length,
        benchmarkedTradeCount: slippageCount,
        totalAuditedVolumeUsd,
        totalEstimatedDragUsd,
        averageSlippageBps: avgSlippageBps,
        executionGrade: gradeFromSlippage(avgSlippageBps, slippageCount),
        topTokenPnls,
        trades,
        holdingsCount: balAttrs?.total_holdings || 0,
        totalHoldingsUsd: toNum(balAttrs?.total_value_usd),
      },
      provenance: {
        mode: tradesRes.mode,
        endpoints,
        fetchedAt: new Date().toISOString(),
        cacheHit: tradesRes.cacheHit,
      },
    };
  } catch (err) {
    return {
      audit: {
        walletAddress,
        totalRealizedPnlUsd: 0,
        totalUnrealizedPnlUsd: 0,
        totalTokensTraded: 0,
        auditedTradeCount: 0,
        benchmarkedTradeCount: 0,
        totalAuditedVolumeUsd: 0,
        totalEstimatedDragUsd: 0,
        averageSlippageBps: null,
        executionGrade: "N/A",
        topTokenPnls: [],
        trades: [],
        holdingsCount: 0,
        totalHoldingsUsd: 0,
      },
      provenance: {
        mode: "fallback",
        endpoints,
        fetchedAt: new Date().toISOString(),
        cacheHit: false,
        note: err instanceof Error ? err.message : "Wallet audit unavailable",
      },
    };
  }
}

const SOLANA_RWA_TOKENS: Array<{
  rwaId: string;
  symbolMatch: string;
  solanaSymbol: string;
  mint: string;
}> = [
  {
    rwaId: "nvidia",
    symbolMatch: "NVDA",
    solanaSymbol: "NVDAx",
    mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  },
  {
    rwaId: "spacex",
    symbolMatch: "SPCX",
    solanaSymbol: "SPCX",
    mint: "SPCXxcqXj6e5dJDVNovHN8744zkbhM2bYudU45BimGb",
  },
  {
    rwaId: "eli-lilly",
    symbolMatch: "LLY",
    solanaSymbol: "LLY",
    mint: "LLYuwZ33keFihgwoxXsBawy31AiRFLFSva32TYq5TvD",
  },
  {
    rwaId: "micron-technology",
    symbolMatch: "MU",
    solanaSymbol: "MU",
    mint: "MUxEsUKSMACyw5fZf68wxf5FLnZVhtU9CwH8uNNGay1",
  },
  {
    rwaId: "berkshire-hathaway",
    symbolMatch: "BRK",
    solanaSymbol: "BRK.Bx",
    mint: "Xs6B6zawENwAbWVi7w92rjazLuAr5Az59qgWKcNb45x",
  },
];

export async function getRwaOverview(): Promise<{
  rwas: RwaMarketItem[];
  solanaRwaPools: PoolSummary[];
  solanaRwaSpreads: RwaSolanaSpreadItem[];
  provenance: ProvenanceInfo;
}> {
  const rwaPath = "/rwas/markets?per_page=35&page=1";
  const megaPath =
    "/onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock&sort=h24_volume_usd_desc&page=1";
  const solanaPricePath = `/onchain/simple/networks/solana/token_price/${SOLANA_RWA_TOKENS.map(
    (t) => t.mint
  ).join(",")}`;

  try {
    const [rwaRes, megaRes, solPriceRes] = await Promise.all([
      fetchCg<
        Array<{
          id: string;
          symbol: string;
          name: string;
          asset_type: string;
          image?: string;
          tokenized_market_data?: {
            current_price?: number;
            market_cap?: number;
            total_volume?: number;
            high_24h?: number;
            low_24h?: number;
            price_change_percentage_24h?: number;
            last_updated?: string;
          };
        }>
      >(rwaPath, 120),
      fetchCg<{ data: RawPoolItem[] }>(megaPath, 90).catch(() => null),
      fetchCg<{
        data: { attributes: { token_prices: Record<string, string> } };
      }>(solanaPricePath, 60).catch(() => null),
    ]);

    const rwas: RwaMarketItem[] = (rwaRes.data || [])
      .filter((r) => r.tokenized_market_data?.current_price)
      .map((r) => {
        const m = r.tokenized_market_data!;
        const high = toNum(m.high_24h);
        const low = toNum(m.low_24h);
        const spread = low > 0 ? ((high - low) / low) * 100 : 0;
        return {
          id: r.id,
          symbol: r.symbol.toUpperCase(),
          name: r.name,
          assetType: r.asset_type,
          imageUrl: r.image || null,
          currentPrice: toNum(m.current_price),
          marketCap: toNum(m.market_cap),
          totalVolume24h: toNum(m.total_volume),
          high24h: high,
          low24h: low,
          priceChange24hPct: toNum(m.price_change_percentage_24h),
          intradaySpreadPct: spread,
          lastUpdated: m.last_updated || new Date().toISOString(),
        };
      });

    const tokenPrices = solPriceRes?.data.data?.attributes?.token_prices || {};
    const solanaRwaSpreads: RwaSolanaSpreadItem[] = [];
    for (const item of SOLANA_RWA_TOKENS) {
      const solPrice = toNum(tokenPrices[item.mint], 0);
      const bench = rwas.find(
        (r) =>
          r.id === item.rwaId ||
          r.symbol.toUpperCase() === item.symbolMatch.toUpperCase()
      );
      if (solPrice > 0 && bench && bench.currentPrice > 0) {
        const { premiumBps, premiumPct } = computeRwaPremiumBps(
          solPrice,
          bench.currentPrice
        );
        solanaRwaSpreads.push({
          rwaId: bench.id,
          assetName: bench.name,
          solanaSymbol: item.solanaSymbol,
          solanaMint: item.mint,
          solanaPoolPriceUsd: solPrice,
          globalBenchmarkUsd: bench.currentPrice,
          premiumBps,
          premiumPct,
          solscanUrl: `https://solscan.io/token/${item.mint}`,
        });
      }
    }

    const solanaRwaPools = (megaRes?.data.data || []).map((p) => normalizePool(p, true));

    return {
      rwas,
      solanaRwaPools,
      solanaRwaSpreads,
      provenance: {
        mode: rwaRes.mode,
        endpoints: [rwaPath, megaPath, solanaPricePath],
        fetchedAt: new Date().toISOString(),
        cacheHit: rwaRes.cacheHit,
      },
    };
  } catch (err) {
    return {
      rwas: [],
      solanaRwaPools: [],
      solanaRwaSpreads: [],
      provenance: {
        mode: "fallback",
        endpoints: [rwaPath, megaPath, solanaPricePath],
        fetchedAt: new Date().toISOString(),
        cacheHit: false,
        note: err instanceof Error ? err.message : "RWA feed unavailable",
      },
    };
  }
}

const FALLBACK_POOLS: PoolSummary[] = [
  {
    id: "solana_zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX",
    address: "zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX",
    name: "STONK / SOL",
    dex: "meteora",
    baseTokenAddress: "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
    baseTokenSymbol: "STONK",
    quoteTokenAddress: "So11111111111111111111111111111111111111112",
    quoteTokenSymbol: "SOL",
    basePriceUsd: 0.055,
    reserveUsd: 519827,
    volume24hUsd: 10693684,
    priceChange24hPct: 14.2,
    fdvUsd: 55000000,
    marketCapUsd: 55000000,
    poolCreatedAt: "2026-11-20T00:00:00Z",
    isRwaPair: false,
  },
];

function buildFallbackCandles(): OhlcvCandle[] {
  const now = Math.floor(Date.now() / 1000);
  const out: OhlcvCandle[] = [];
  let p = 0.048;
  for (let i = 47; i >= 0; i--) {
    const wave = Math.sin(i / 4) * 0.004 + (47 - i) * 0.00018;
    const open = p;
    const close = Math.max(0.02, 0.048 + wave);
    p = close;
    out.push({
      timestamp: now - i * 3600,
      open,
      high: Math.max(open, close) * 1.03,
      low: Math.min(open, close) * 0.97,
      close,
      volumeUsd: 180000 + (i % 7) * 45000,
    });
  }
  return out;
}
