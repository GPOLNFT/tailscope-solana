import { NextRequest, NextResponse } from "next/server";
import { getWalletExecutionAudit } from "@/lib/coingecko";

const DEFAULT_SAMPLE_WALLET = "Gw416WZtWmFACX12L1f3RcSMTygktLgYxTL5GV2uAA3Z";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const address = (searchParams.get("address") || DEFAULT_SAMPLE_WALLET).trim();

  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return NextResponse.json(
      { error: "Invalid Solana wallet address format." },
      { status: 400 }
    );
  }

  const data = await getWalletExecutionAudit(address);
  return NextResponse.json(data);
}
