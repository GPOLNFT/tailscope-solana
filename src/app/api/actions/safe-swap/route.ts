import { NextRequest, NextResponse } from "next/server";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { verifySolanaPoolSnapshot } from "@/lib/coingecko";
import { computeAmmPriceImpactPct, computeMaxSafeOrderUsd } from "@/lib/math";
import { checkRateLimit, getClientIp, isValidSolanaAddress } from "@/lib/security";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);
const DEFAULT_POOL_ADDRESS = "zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept-Encoding",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`actions-get:${getClientIp(req.headers)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry shortly." },
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          "Retry-After": "60",
        },
      }
    );
  }

  const { searchParams } = new URL(req.url);
  const poolAddress = (
    searchParams.get("poolAddress") || DEFAULT_POOL_ADDRESS
  ).trim();

  if (!isValidSolanaAddress(poolAddress)) {
    return NextResponse.json(
      { error: "Invalid Solana poolAddress format." },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    const verified = await verifySolanaPoolSnapshot(poolAddress);
    const maxSafe1Pct = Math.round(
      computeMaxSafeOrderUsd(verified.reserveUsd, 1)
    );

    return NextResponse.json(
      {
        title: `TailScope Verified Risk Snapshot (${verified.poolName})`,
        icon: "https://www.coingecko.com/favicon.ico",
        description: `Record an onchain Solana Memo snapshot certifying server-verified CoinGecko pool reserve ($${Math.round(
          verified.reserveUsd
        ).toLocaleString("en-US")}) and estimated <=1% impact cap ($${maxSafe1Pct.toLocaleString(
          "en-US"
        )}). Estimate only; not a trade execution guarantee.`,
        label: "Sign Verified Risk Snapshot",
        links: {
          actions: [
            {
              label: `Snapshot <=1% Cap ($${maxSafe1Pct.toLocaleString("en-US")})`,
              href: `/api/actions/safe-swap?poolAddress=${encodeURIComponent(
                verified.poolAddress
              )}&orderUsd=${maxSafe1Pct}`,
            },
            {
              label: "Custom Order Size Snapshot",
              href: `/api/actions/safe-swap?poolAddress=${encodeURIComponent(
                verified.poolAddress
              )}&orderUsd={orderUsd}`,
              parameters: [
                {
                  name: "orderUsd",
                  label: "Planned order size in USD (10 - 10,000,000)",
                  required: true,
                },
              ],
            },
          ],
        },
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify pool snapshot from CoinGecko",
      },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`actions-post:${getClientIp(req.headers)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry shortly." },
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          "Retry-After": "60",
        },
      }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const poolAddress = (
      searchParams.get("poolAddress") || DEFAULT_POOL_ADDRESS
    ).trim();
    const orderUsdRaw = Number(searchParams.get("orderUsd"));
    const orderUsd =
      Number.isFinite(orderUsdRaw) && orderUsdRaw >= 10
        ? Math.min(10_000_000, orderUsdRaw)
        : 1000;

    if (!isValidSolanaAddress(poolAddress)) {
      return NextResponse.json(
        { error: "Invalid Solana poolAddress format." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    let body: { account?: string };
    try {
      body = (await req.json()) as { account?: string };
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    if (!body?.account || !isValidSolanaAddress(body.account)) {
      return NextResponse.json(
        { error: "Missing or invalid Solana account public key." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    // Re-fetch authoritative pool reserve directly from CoinGecko server-side
    const verified = await verifySolanaPoolSnapshot(poolAddress);

    const account = new PublicKey(body.account.trim());
    const impactPct = computeAmmPriceImpactPct(orderUsd, verified.reserveUsd);
    const maxSafe = computeMaxSafeOrderUsd(verified.reserveUsd, 1);

    const memoText = JSON.stringify({
      app: "TailScope",
      type: "VerifiedRiskSnapshot",
      poolAddress: verified.poolAddress,
      pool: verified.poolName,
      dex: verified.dex,
      verifiedReserveUsd: Math.round(verified.reserveUsd),
      plannedOrderUsd: Math.round(orderUsd),
      estAmmImpactPct: Number(impactPct.toFixed(3)),
      estMax1PctOrderUsd: Math.round(maxSafe),
      source: "CoinGecko API",
      cgMode: verified.mode,
      verifiedAt: verified.verifiedAt,
    });

    const rpcCandidates = [
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
      "https://api.mainnet-beta.solana.com",
      "https://solana-rpc.publicnode.com",
    ].filter((u): u is string => Boolean(u && u.trim()));

    let blockhash = "";
    let lastValidBlockHeight = 0;
    let lastRpcErr: unknown = null;

    for (const rpcUrl of rpcCandidates) {
      try {
        const connection = new Connection(rpcUrl, "confirmed");
        const latest = await connection.getLatestBlockhash("confirmed");
        blockhash = latest.blockhash;
        lastValidBlockHeight = latest.lastValidBlockHeight;
        break;
      } catch (rpcErr) {
        lastRpcErr = rpcErr;
      }
    }

    if (!blockhash) {
      throw lastRpcErr instanceof Error
        ? lastRpcErr
        : new Error("Unable to fetch recent Solana blockhash");
    }

    const tx = new Transaction({
      feePayer: account,
      blockhash,
      lastValidBlockHeight,
    });

    tx.add(
      new TransactionInstruction({
        keys: [{ pubkey: account, isSigner: true, isWritable: false }],
        programId: MEMO_PROGRAM_ID,
        data: Buffer.from(memoText, "utf-8"),
      })
    );

    const serialized = Buffer.from(
      tx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");

    return NextResponse.json(
      {
        transaction: serialized,
        snapshot: verified,
        message: `Verified Risk Snapshot (${verified.poolName}, reserve $${Math.round(
          verified.reserveUsd
        ).toLocaleString("en-US")}): $${Math.round(orderUsd).toLocaleString(
          "en-US"
        )} order = ~${impactPct.toFixed(2)}% estimated AMM impact.`,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to build Solana Action snapshot transaction",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
