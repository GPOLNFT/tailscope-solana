import { NextRequest, NextResponse } from "next/server";
import { getSolanaPools } from "@/lib/coingecko";
import { checkRateLimit, getClientIp } from "@/lib/security";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`pools:${getClientIp(req.headers)}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry shortly." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(req.url);
  const categoryParam = searchParams.get("category") || "trending";
  const query = searchParams.get("query")?.slice(0, 64) || undefined;

  const category =
    categoryParam === "rwa" ||
    categoryParam === "new" ||
    categoryParam === "search"
      ? categoryParam
      : "trending";

  const result = await getSolanaPools(category, query);
  return NextResponse.json(result);
}
