export type DataMode = "live-pro" | "live-demo" | "fallback";

export interface ProvenanceInfo {
  mode: DataMode;
  endpoints: string[];
  fetchedAt: string;
  cacheHit: boolean;
  note?: string;
}

export interface PoolSummary {
  id: string;
  address: string;
  name: string;
  dex: string;
  baseTokenAddress: string;
  baseTokenSymbol: string;
  quoteTokenAddress: string;
  quoteTokenSymbol: string;
  basePriceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  poolCreatedAt: string | null;
  isRwaPair: boolean;
}

export interface SiblingPoolVenue {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number;
  volume24hUsd: number;
  turnoverRatio: number;
  est24hFeeAprPct: number;
  safeMax1PctUsd: number;
}

export interface OhlcvCandle {
  timestamp: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
}

export interface PoolTrade {
  txHash: string;
  timestamp: string;
  kind: "buy" | "sell";
  volumeUsd: number;
  priceFromUsd: number;
  priceToUsd: number;
  traderAddress: string;
}

export interface TokenSecurityInfo {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  gtScore: number | null;
  gtVerified: boolean;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  top10HolderPct: number | null;
  holderDistribution: {
    top10: number | null;
    next10: number | null;
    next20: number | null;
    rest: number | null;
  };
  riskScore: number; // 0 (safest) to 100 (highest risk)
  riskFlags: Array<{
    severity: "low" | "medium" | "high";
    label: string;
    detail: string;
  }>;
}

export interface LpBacktestParams {
  capitalUsd: number;
  feeTierBps: number;
  rangeMultiplier: number; // 1 = full-range x*y=k, 2 = +-50% CLMM-style, 4 = tight CLMM
  reserveUsd: number;
}

export interface LpTimelinePoint {
  timestamp: number;
  dateLabel: string;
  price: number;
  volumeUsd: number;
  hodlValueUsd: number;
  lpValueWithoutFeesUsd: number;
  cumulativeFeesUsd: number;
  netLpValueUsd: number;
  impermanentLossUsd: number;
  impermanentLossPct: number;
  inRange: boolean;
}

export interface LpBacktestResult {
  entryPrice: number;
  exitPrice: number;
  priceReturnPct: number;
  finalHodlUsd: number;
  finalLpUsd: number;
  cumulativeFeesUsd: number;
  impermanentLossUsd: number;
  impermanentLossPct: number;
  netVsHodlUsd: number;
  netReturnPct: number;
  annualizedFeeAprPct: number;
  maxDrawdownPct: number;
  inRangeTimePct: number;
  safeMaxOrder1PctUsd: number;
  safeMaxOrder2_5PctUsd: number;
  timeline: LpTimelinePoint[];
}

export interface WalletTradeItem {
  id: string;
  poolAddress: string;
  poolDex: string;
  timestamp: string;
  txHash: string;
  kind: "buy" | "sell";
  fromTokenAddress: string;
  toTokenAddress: string;
  fromAmount: number;
  toAmount: number;
  executedPriceUsd: number;
  volumeUsd: number;
  benchmarkPriceUsd: number | null;
  executionSlippageBps: number | null;
  estimatedDragUsd: number;
}

export interface WalletTokenPnl {
  address: string;
  symbol: string;
  name: string;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  buyCount: number;
  sellCount: number;
  totalBuyUsd: number;
  totalSellUsd: number;
}

export interface WalletAuditResult {
  walletAddress: string;
  totalRealizedPnlUsd: number;
  totalUnrealizedPnlUsd: number;
  totalTokensTraded: number;
  auditedTradeCount: number;
  benchmarkedTradeCount: number;
  totalAuditedVolumeUsd: number;
  totalEstimatedDragUsd: number;
  averageSlippageBps: number | null;
  executionGrade: "A" | "B" | "C" | "D" | "F" | "N/A";
  topTokenPnls: WalletTokenPnl[];
  trades: WalletTradeItem[];
  holdingsCount: number;
  totalHoldingsUsd: number;
}

export interface RwaMarketItem {
  id: string;
  symbol: string;
  name: string;
  assetType: string;
  imageUrl: string | null;
  currentPrice: number;
  marketCap: number;
  totalVolume24h: number;
  high24h: number;
  low24h: number;
  priceChange24hPct: number;
  intradaySpreadPct: number;
  lastUpdated: string;
}

export interface RwaSolanaSpreadItem {
  rwaId: string;
  assetName: string;
  solanaSymbol: string;
  solanaMint: string;
  solanaPoolPriceUsd: number;
  globalBenchmarkUsd: number;
  premiumBps: number;
  premiumPct: number;
  solscanUrl: string;
}
