import { NextRequest, NextResponse } from "next/server";
import { getPoolDeepAnalysis } from "@/lib/coingecko";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const poolAddress =
    searchParams.get("pool") || "zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX";
  const timeframe = searchParams.get("timeframe") === "day" ? "day" : "hour";
  const limit = Math.min(180, Math.max(12, Number(searchParams.get("limit")) || 72));
  const capitalUsd = Math.min(10_000_000, Math.max(10, Number(searchParams.get("capital")) || 1000));
  const feeTierBps = Math.min(500, Math.max(1, Number(searchParams.get("feeBps")) || 25));
  const rangeMultiplier = Math.min(8, Math.max(1, Number(searchParams.get("range")) || 1));

  const data = await getPoolDeepAnalysis({
    poolAddress,
    timeframe,
    limit,
    capitalUsd,
    feeTierBps,
    rangeMultiplier,
  });

  return NextResponse.json(data);
}
