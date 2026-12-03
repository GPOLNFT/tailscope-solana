import { NextRequest, NextResponse } from "next/server";
import { getSolanaPools } from "@/lib/coingecko";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const categoryParam = searchParams.get("category") || "trending";
  const query = searchParams.get("query") || undefined;

  const category =
    categoryParam === "rwa" ||
    categoryParam === "new" ||
    categoryParam === "search"
      ? categoryParam
      : "trending";

  const result = await getSolanaPools(category, query);
  return NextResponse.json(result);
}
