import { NextRequest, NextResponse } from "next/server";
import { getRwaOverview } from "@/lib/coingecko";
import { checkRateLimit, getClientIp } from "@/lib/security";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`rwas:${getClientIp(req.headers)}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry shortly." },
      { status: 429 }
    );
  }

  const data = await getRwaOverview();
  return NextResponse.json(data);
}
