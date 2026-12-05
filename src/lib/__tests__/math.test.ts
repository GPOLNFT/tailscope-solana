import { describe, expect, it } from "vitest";
import {
  computeAmmPriceImpactPct,
  computeClmmPositionValue,
  computeFullRangeIlRatio,
  computeMaxSafeOrderUsd,
  computePoolVenueMetrics,
  computeRwaPremiumBps,
  evaluateTradeExecution,
  gradeFromSlippage,
  scoreTokenRisk,
  simulateLpBacktest,
} from "../math";

describe("TailScope quantitative risk & LP math", () => {
  it("computes classic 2x Impermanent Loss accurately (~ -5.72%)", () => {
    const il = computeFullRangeIlRatio(2);
    expect(il).toBeCloseTo(-0.05719, 4);
    expect(computeFullRangeIlRatio(1)).toBeCloseTo(0, 8);
  });

  it("computes AMM price impact and inverse safe max order consistently", () => {
    const reserveUsd = 200_000;
    const max1Pct = computeMaxSafeOrderUsd(reserveUsd, 1);
    const impactAtMax = computeAmmPriceImpactPct(max1Pct, reserveUsd);
    expect(impactAtMax).toBeCloseTo(1, 5);
  });

  it("simulates LP backtest with fees beating HODL on flat volatile price", () => {
    const candles = [
      { timestamp: 1700000000, open: 10, high: 11, low: 9, close: 10, volumeUsd: 500_000 },
      { timestamp: 1700003600, open: 10, high: 12, low: 9.5, close: 11, volumeUsd: 500_000 },
      { timestamp: 1700007200, open: 11, high: 11.2, low: 9.8, close: 10, volumeUsd: 500_000 },
    ];
    const result = simulateLpBacktest(candles, {
      capitalUsd: 1000,
      feeTierBps: 30,
      rangeMultiplier: 1,
      reserveUsd: 100_000,
    });
    expect(result.impermanentLossPct).toBeCloseTo(0, 4);
    expect(result.cumulativeFeesUsd).toBeGreaterThan(40);
    expect(result.netVsHodlUsd).toBeGreaterThan(40);
  });

  it("scores execution drag negatively when buying above benchmark", () => {
    const res = evaluateTradeExecution("buy", 102, 100, 1000);
    expect(res.slippageBps).toBe(-200);
    expect(res.dragUsd).toBeCloseTo(20, 4);
  });

  it("treats 'no' authorities as safe while flagging active authorities", () => {
    const safe = scoreTokenRisk({
      address: "So111",
      symbol: "SAFE",
      name: "Safe Token",
      imageUrl: null,
      gtScore: 85,
      gtVerified: true,
      mintAuthority: "no",
      freezeAuthority: "no",
      top10HolderPct: 20,
      next10HolderPct: 10,
      next20HolderPct: 10,
      restHolderPct: 60,
      reserveUsd: 500_000,
    });
    expect(safe.riskScore).toBeLessThan(20);

    const risky = scoreTokenRisk({
      address: "Risk111",
      symbol: "RISK",
      name: "Risk Token",
      imageUrl: null,
      gtScore: 40,
      gtVerified: false,
      mintAuthority: "AuthPubkey111",
      freezeAuthority: "FreezePubkey111",
      top10HolderPct: 75,
      next10HolderPct: 10,
      next20HolderPct: 5,
      restHolderPct: 10,
      reserveUsd: 10_000,
    });
    expect(risky.riskScore).toBeGreaterThanOrEqual(90);
  });

  it("computes LP venue metrics and RWA onchain premium bps accurately", () => {
    const venue = computePoolVenueMetrics(100_000, 200_000, 25);
    expect(venue.turnoverRatio).toBeCloseTo(2, 4);
    expect(venue.est24hFeeAprPct).toBeCloseTo(182.5, 2);

    const spread = computeRwaPremiumBps(147.34, 145.88);
    expect(spread.premiumBps).toBe(100);
    expect(spread.premiumPct).toBeCloseTo(1.0, 1);
  });

  it("matches exact full-range x*y=k and caps CLMM upside at upper range bound", () => {
    // Full range at 2x price: HODL = 1500, LP = 1000 * sqrt(2) = 1414.2136 (IL = -5.719%)
    const fullVal = computeClmmPositionValue(1000, 2, 0, Number.POSITIVE_INFINITY);
    expect(fullVal).toBeCloseTo(1000 * Math.SQRT2, 4);

    // Concentrated [1/1.5, 1.5] when price hits 2.0 (> 1.5 upper bound):
    // Value locks at 100% quote USD once above upper bound (strictly < 1500 HODL)
    const clmmAt15 = computeClmmPositionValue(1000, 1.5, 1 / 1.5, 1.5);
    const clmmAt20 = computeClmmPositionValue(1000, 2.0, 1 / 1.5, 1.5);
    expect(clmmAt20).toBeCloseTo(clmmAt15, 6);
    expect(clmmAt20).toBeLessThan(1500);
  });

  it("returns N/A execution grade when benchmarked trade count is insufficient", () => {
    expect(gradeFromSlippage(null, 0)).toBe("N/A");
    expect(gradeFromSlippage(0, 0)).toBe("N/A");
    expect(gradeFromSlippage(0, 1)).toBe("N/A");
    expect(gradeFromSlippage(0, 2)).toBe("A");
    expect(gradeFromSlippage(-100, 3)).toBe("D");
  });
});
