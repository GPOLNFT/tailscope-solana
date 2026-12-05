import type {
  LpBacktestParams,
  LpBacktestResult,
  LpTimelinePoint,
  TokenSecurityInfo,
} from "./types";

/**
 * Formats unix timestamp (seconds) into concise UTC date label.
 */
function formatCandleDate(tsSeconds: number): string {
  const d = new Date(tsSeconds * 1000);
  const month = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const day = d.getUTCDate();
  const hour = String(d.getUTCHours()).padStart(2, "0");
  return `${month} ${day} ${hour}:00`;
}

/**
 * Computes constant-product AMM Impermanent Loss ratio for price move r = P_t / P_0.
 * Returns <= 0 (e.g. -0.05719 for a 2x price move).
 */
export function computeFullRangeIlRatio(priceRatio: number): number {
  if (!Number.isFinite(priceRatio) || priceRatio <= 0) return 0;
  return (2 * Math.sqrt(priceRatio)) / (1 + priceRatio) - 1;
}

/**
 * Estimates AMM price impact (%) for a single-sided swap of `orderUsd` against
 * a balanced pool with total reserve `reserveUsd`.
 */
export function computeAmmPriceImpactPct(orderUsd: number, reserveUsd: number): number {
  if (orderUsd <= 0 || reserveUsd <= 0) return 0;
  const sideReserve = reserveUsd / 2;
  return (orderUsd / (sideReserve + orderUsd)) * 100;
}

/**
 * Computes maximum order size in USD that keeps AMM price impact <= targetPct.
 */
export function computeMaxSafeOrderUsd(reserveUsd: number, targetImpactPct: number): number {
  if (reserveUsd <= 0 || targetImpactPct <= 0 || targetImpactPct >= 100) return 0;
  const f = targetImpactPct / 100;
  const sideReserve = reserveUsd / 2;
  return (sideReserve * f) / (1 - f);
}

/**
 * Computes closed-form concentrated liquidity (CLMM) position value excluding fees
 * over symmetric price range [1/rangeFactor, rangeFactor] around entry price P_0.
 * Reduces identically to constant-product (x*y=k) when isConcentrated is false.
 */
export function computeClmmPositionValue(
  capitalUsd: number,
  priceRatio: number,
  lowerRatio: number,
  upperRatio: number
): number {
  if (capitalUsd <= 0 || priceRatio <= 0) return 0;
  if (lowerRatio <= 0 && !Number.isFinite(upperRatio)) {
    return capitalUsd * Math.sqrt(priceRatio);
  }
  const sqrtRa = Math.sqrt(lowerRatio);
  const sqrtRb = Math.sqrt(upperRatio);
  const v0 = 2 - sqrtRa - 1 / sqrtRb;
  if (v0 <= 0) return 0;
  const liquidity = capitalUsd / v0;
  const clamped = Math.min(upperRatio, Math.max(lowerRatio, priceRatio));
  const sqrtRc = Math.sqrt(clamped);
  const baseQty = liquidity * (1 / sqrtRc - 1 / sqrtRb);
  const quoteQty = liquidity * (sqrtRc - sqrtRa);
  return baseQty * priceRatio + quoteQty;
}

/**
 * Simulates survivorship-bias-free LP performance across historical pool OHLCV candles.
 * Compares 50/50 HODL vs. constant-product (x*y=k) or closed-form CLMM [Pa, Pb] inventory
 * plus estimated volume-share fee yield.
 */
export function simulateLpBacktest(
  candlesInput: Array<{
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volumeUsd: number;
  }>,
  params: LpBacktestParams
): LpBacktestResult {
  const candles = [...candlesInput]
    .filter((c) => Number.isFinite(c.close) && c.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (candles.length === 0) {
    return {
      entryPrice: 0,
      exitPrice: 0,
      priceReturnPct: 0,
      finalHodlUsd: params.capitalUsd,
      finalLpUsd: params.capitalUsd,
      cumulativeFeesUsd: 0,
      impermanentLossUsd: 0,
      impermanentLossPct: 0,
      netVsHodlUsd: 0,
      netReturnPct: 0,
      annualizedFeeAprPct: 0,
      maxDrawdownPct: 0,
      inRangeTimePct: 100,
      safeMaxOrder1PctUsd: computeMaxSafeOrderUsd(params.reserveUsd, 1),
      safeMaxOrder2_5PctUsd: computeMaxSafeOrderUsd(params.reserveUsd, 2.5),
      timeline: [],
    };
  }

  const entryPrice = candles[0].open > 0 ? candles[0].open : candles[0].close;
  const feeRate = Math.max(0, params.feeTierBps) / 10_000;
  const effectiveReserve = Math.max(params.reserveUsd, params.capitalUsd * 2, 1000);
  const capitalShare = params.capitalUsd / effectiveReserve;

  // Symmetric CLMM bounds around entryPrice:
  // rangeMultiplier = 1 => full-range [0, Inf]
  // rangeMultiplier = 2 => [P0 / 1.5, P0 * 1.5]
  // rangeMultiplier = 4 => [P0 / 1.2, P0 * 1.2]
  const isConcentrated = params.rangeMultiplier > 1;
  const bandFactor = params.rangeMultiplier >= 4 ? 1.2 : params.rangeMultiplier >= 2 ? 1.5 : 1;
  const lowerRatio = isConcentrated ? 1 / bandFactor : 0;
  const upperRatio = isConcentrated ? bandFactor : Number.POSITIVE_INFINITY;
  const lowerBound = isConcentrated ? entryPrice * lowerRatio : 0;
  const upperBound = isConcentrated ? entryPrice * upperRatio : Number.POSITIVE_INFINITY;

  let cumulativeFeesUsd = 0;
  let peakLpValue = params.capitalUsd;
  let maxDrawdownPct = 0;
  let inRangeCandles = 0;

  const timeline: LpTimelinePoint[] = candles.map((c) => {
    const ratio = c.close / entryPrice;
    const inRange = c.close >= lowerBound && c.close <= upperBound;
    if (inRange) inRangeCandles += 1;

    const poolFeeTotal = Math.max(0, c.volumeUsd) * feeRate;
    const rangeBoost = inRange ? params.rangeMultiplier : 0;
    const feeEarned = poolFeeTotal * capitalShare * rangeBoost;
    cumulativeFeesUsd += feeEarned;

    const hodlValueUsd = params.capitalUsd * (0.5 * ratio + 0.5);
    const lpValueWithoutFeesUsd = computeClmmPositionValue(
      params.capitalUsd,
      ratio,
      lowerRatio,
      upperRatio
    );
    const impermanentLossUsd = lpValueWithoutFeesUsd - hodlValueUsd;
    const adjustedIlRatio = hodlValueUsd > 0 ? impermanentLossUsd / hodlValueUsd : 0;
    const netLpValueUsd = lpValueWithoutFeesUsd + cumulativeFeesUsd;

    if (netLpValueUsd > peakLpValue) peakLpValue = netLpValueUsd;
    const drawdown = peakLpValue > 0 ? ((peakLpValue - netLpValueUsd) / peakLpValue) * 100 : 0;
    if (drawdown > maxDrawdownPct) maxDrawdownPct = drawdown;

    return {
      timestamp: c.timestamp,
      dateLabel: formatCandleDate(c.timestamp),
      price: c.close,
      volumeUsd: c.volumeUsd,
      hodlValueUsd,
      lpValueWithoutFeesUsd,
      cumulativeFeesUsd,
      netLpValueUsd,
      impermanentLossUsd,
      impermanentLossPct: adjustedIlRatio * 100,
      inRange,
    };
  });

  const last = timeline[timeline.length - 1];
  const elapsedSeconds = Math.max(
    3600,
    candles[candles.length - 1].timestamp - candles[0].timestamp || candles.length * 3600
  );
  const elapsedDays = elapsedSeconds / 86400;
  const annualizedFeeAprPct =
    params.capitalUsd > 0 && elapsedDays > 0
      ? ((cumulativeFeesUsd / params.capitalUsd) * (365 / elapsedDays)) * 100
      : 0;

  return {
    entryPrice,
    exitPrice: last.price,
    priceReturnPct: ((last.price - entryPrice) / entryPrice) * 100,
    finalHodlUsd: last.hodlValueUsd,
    finalLpUsd: last.netLpValueUsd,
    cumulativeFeesUsd,
    impermanentLossUsd: last.impermanentLossUsd,
    impermanentLossPct: last.impermanentLossPct,
    netVsHodlUsd: last.netLpValueUsd - last.hodlValueUsd,
    netReturnPct: ((last.netLpValueUsd - params.capitalUsd) / params.capitalUsd) * 100,
    annualizedFeeAprPct,
    maxDrawdownPct,
    inRangeTimePct: (inRangeCandles / timeline.length) * 100,
    safeMaxOrder1PctUsd: computeMaxSafeOrderUsd(params.reserveUsd, 1),
    safeMaxOrder2_5PctUsd: computeMaxSafeOrderUsd(params.reserveUsd, 2.5),
    timeline,
  };
}

/**
 * Benchmarks an executed swap price against the closest pool OHLCV candle close.
 * Positive bps = favorable execution; negative bps = slippage/timing drag.
 */
export function evaluateTradeExecution(
  kind: "buy" | "sell",
  executedPriceUsd: number,
  benchmarkPriceUsd: number | null,
  volumeUsd: number
): { slippageBps: number | null; dragUsd: number } {
  if (
    !benchmarkPriceUsd ||
    benchmarkPriceUsd <= 0 ||
    !Number.isFinite(executedPriceUsd) ||
    executedPriceUsd <= 0
  ) {
    return { slippageBps: null, dragUsd: 0 };
  }

  // For buys, paying lower than benchmark is positive; paying higher is negative.
  // For sells, receiving higher than benchmark is positive; receiving lower is negative.
  const rawDiffRatio =
    kind === "buy"
      ? (benchmarkPriceUsd - executedPriceUsd) / benchmarkPriceUsd
      : (executedPriceUsd - benchmarkPriceUsd) / benchmarkPriceUsd;

  // Clamp outlier cross-routing anomalies to +/- 2500 bps (25%) for clean summary stats
  const clampedRatio = Math.max(-0.25, Math.min(0.25, rawDiffRatio));
  const slippageBps = Math.round(clampedRatio * 10_000);
  const dragUsd = clampedRatio < 0 ? Math.abs(clampedRatio) * volumeUsd : 0;

  return { slippageBps, dragUsd };
}

/**
 * Derives an itemized, transparent 0-100 token risk score from CoinGecko onchain token info.
 */
export function scoreTokenRisk(params: {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  gtScore: number | null;
  gtVerified: boolean;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  top10HolderPct: number | null;
  next10HolderPct: number | null;
  next20HolderPct: number | null;
  restHolderPct: number | null;
  reserveUsd?: number;
}): TokenSecurityInfo {
  let riskScore = 15;
  const riskFlags: TokenSecurityInfo["riskFlags"] = [];

  if (!params.gtVerified) {
    riskScore += 15;
    riskFlags.push({
      severity: "medium",
      label: "Unverified Metadata",
      detail: "Token does not carry GeckoTerminal GT Verified status.",
    });
  } else {
    riskFlags.push({
      severity: "low",
      label: "GT Verified",
      detail: "Metadata verified on GeckoTerminal.",
    });
  }

  const hasActiveMint =
    Boolean(params.mintAuthority) &&
    !["no", "none", "null", "false", "disabled"].includes(
      params.mintAuthority!.toLowerCase()
    );
  const hasActiveFreeze =
    Boolean(params.freezeAuthority) &&
    !["no", "none", "null", "false", "disabled"].includes(
      params.freezeAuthority!.toLowerCase()
    );

  if (hasActiveMint) {
    riskScore += 22;
    riskFlags.push({
      severity: "high",
      label: "Active Mint Authority",
      detail: "Supply can potentially be minted by the authority address.",
    });
  }

  if (hasActiveFreeze) {
    riskScore += 18;
    riskFlags.push({
      severity: "high",
      label: "Active Freeze Authority",
      detail: "Token accounts could be frozen by the freeze authority.",
    });
  }

  if (params.top10HolderPct !== null) {
    if (params.top10HolderPct >= 60) {
      riskScore += 25;
      riskFlags.push({
        severity: "high",
        label: `High Top-10 Concentration (${params.top10HolderPct.toFixed(1)}%)`,
        detail: "Top 10 wallets control >= 60% of total supply.",
      });
    } else if (params.top10HolderPct >= 35) {
      riskScore += 12;
      riskFlags.push({
        severity: "medium",
        label: `Moderate Top-10 Concentration (${params.top10HolderPct.toFixed(1)}%)`,
        detail: "Top 10 wallets control 35–60% of total supply.",
      });
    } else {
      riskFlags.push({
        severity: "low",
        label: `Healthy Distribution (${params.top10HolderPct.toFixed(1)}% Top-10)`,
        detail: "Top 10 holders hold under 35% of supply.",
      });
    }
  }

  if (params.gtScore !== null && params.gtScore < 55) {
    riskScore += 15;
    riskFlags.push({
      severity: "medium",
      label: `Low GT Score (${params.gtScore.toFixed(1)}/100)`,
      detail: "Composite GeckoTerminal pool/liquidity/social score is below 55.",
    });
  }

  if (params.reserveUsd !== undefined && params.reserveUsd < 25_000) {
    riskScore += 15;
    riskFlags.push({
      severity: "high",
      label: `Thin Pool Depth ($${Math.round(params.reserveUsd).toLocaleString("en-US")})`,
      detail: "Low USD reserve amplifies price impact and exit slippage.",
    });
  }

  return {
    address: params.address,
    symbol: params.symbol,
    name: params.name,
    imageUrl: params.imageUrl,
    gtScore: params.gtScore,
    gtVerified: params.gtVerified,
    mintAuthority: params.mintAuthority,
    freezeAuthority: params.freezeAuthority,
    top10HolderPct: params.top10HolderPct,
    holderDistribution: {
      top10: params.top10HolderPct,
      next10: params.next10HolderPct,
      next20: params.next20HolderPct,
      rest: params.restHolderPct,
    },
    riskScore: Math.min(100, Math.max(0, riskScore)),
    riskFlags,
  };
}

export function gradeFromSlippage(
  avgSlippageBps: number | null,
  benchmarkedCount = 0
): "A" | "B" | "C" | "D" | "F" | "N/A" {
  if (
    avgSlippageBps === null ||
    !Number.isFinite(avgSlippageBps) ||
    benchmarkedCount < 2
  ) {
    return "N/A";
  }
  if (avgSlippageBps >= -15) return "A";
  if (avgSlippageBps >= -45) return "B";
  if (avgSlippageBps >= -95) return "C";
  if (avgSlippageBps >= -180) return "D";
  return "F";
}

/**
 * Computes comparable LP venue metrics (24h Fee APR, TVL turnover, safe 1% order cap).
 */
export function computePoolVenueMetrics(
  reserveUsd: number,
  volume24hUsd: number,
  feeTierBps = 25
): {
  turnoverRatio: number;
  est24hFeeAprPct: number;
  safeMax1PctUsd: number;
} {
  if (reserveUsd <= 0) {
    return { turnoverRatio: 0, est24hFeeAprPct: 0, safeMax1PctUsd: 0 };
  }
  const turnoverRatio = Math.max(0, volume24hUsd) / reserveUsd;
  const est24hFeeAprPct = turnoverRatio * (feeTierBps / 10_000) * 365 * 100;
  return {
    turnoverRatio,
    est24hFeeAprPct,
    safeMax1PctUsd: computeMaxSafeOrderUsd(reserveUsd, 1),
  };
}

/**
 * Computes onchain Solana RWA token price premium/discount vs CoinGecko RWA benchmark (bps).
 */
export function computeRwaPremiumBps(
  solanaPriceUsd: number,
  benchmarkPriceUsd: number
): { premiumBps: number; premiumPct: number } {
  if (solanaPriceUsd <= 0 || benchmarkPriceUsd <= 0) {
    return { premiumBps: 0, premiumPct: 0 };
  }
  const diffRatio = (solanaPriceUsd - benchmarkPriceUsd) / benchmarkPriceUsd;
  return {
    premiumBps: Math.round(diffRatio * 10_000),
    premiumPct: diffRatio * 100,
  };
}
