import { NextRequest, NextResponse } from "next/server";
import {
  getFreshActiveSolanaTrader,
  getWalletExecutionAudit,
} from "@/lib/coingecko";
import { checkRateLimit, getClientIp, isValidSolanaAddress } from "@/lib/security";

const DEFAULT_SAMPLE_WALLET = "4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`wallet:${getClientIp(req.headers)}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry shortly." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawAddress = searchParams.get("address");
  const isDemo = searchParams.get("demo") === "1" || !rawAddress;
  const address = (rawAddress || DEFAULT_SAMPLE_WALLET).trim();

  if (!isValidSolanaAddress(address)) {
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
