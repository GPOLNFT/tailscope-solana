import { NextResponse } from "next/server";
import { getRwaOverview } from "@/lib/coingecko";

export async function GET() {
  const data = await getRwaOverview();
  return NextResponse.json(data);
}
