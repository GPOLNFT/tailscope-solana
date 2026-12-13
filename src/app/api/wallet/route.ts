import { NextRequest, NextResponse } from "next/server";
import {
  getFreshActiveSolanaTrader,
  getWalletExecutionAudit,
} from "@/lib/coingecko";

const DEFAULT_SAMPLE_WALLET = "4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawAddress = searchParams.get("address");
  const isDemo = searchParams.get("demo") === "1" || !rawAddress;
  const address = (rawAddress || DEFAULT_SAMPLE_WALLET).trim();

  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return NextResponse.json(
      { error: "Invalid Solana wallet address format." },
      { status: 400 }
    );
  }

  let data = await getWalletExecutionAudit(address);
  if (isDemo && data.audit.benchmarkedTradeCount < 2) {
    const fresh = await getFreshActiveSolanaTrader();
    if (fresh && fresh !== address) {
      data = await getWalletExecutionAudit(fresh);
    }
  }
  return NextResponse.json(data);
}
