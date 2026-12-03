import { NextRequest, NextResponse } from "next/server";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { computeAmmPriceImpactPct, computeMaxSafeOrderUsd } from "@/lib/math";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept-Encoding",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const pool = searchParams.get("pool") || "STONK/SOL";
  const reserveUsd = Number(searchParams.get("reserve")) || 500000;
  const maxSafe1Pct = Math.round(computeMaxSafeOrderUsd(reserveUsd, 1));

  return NextResponse.json(
    {
      title: `TailScope Safe-Size Pre-Trade Attestation (${pool})`,
      icon: "https://www.coingecko.com/favicon.ico",
      description: `Record an onchain Solana Memo attestation certifying pool liquidity depth ($${Math.round(
        reserveUsd
      ).toLocaleString("en-US")}) and max <=1% impact order size ($${maxSafe1Pct.toLocaleString(
        "en-US"
      )}) powered by CoinGecko Onchain API.`,
      label: "Sign Risk Attestation",
      links: {
        actions: [
          {
            label: `Attest <=1% Impact ($${maxSafe1Pct.toLocaleString("en-US")})`,
            href: `/api/actions/safe-swap?pool=${encodeURIComponent(
              pool
            )}&reserve=${reserveUsd}&orderUsd=${maxSafe1Pct}`,
          },
          {
            label: "Custom Order Size Check",
            href: `/api/actions/safe-swap?pool=${encodeURIComponent(
              pool
            )}&reserve=${reserveUsd}&orderUsd={orderUsd}`,
            parameters: [
              {
                name: "orderUsd",
                label: "Planned order size in USD",
                required: true,
              },
            ],
          },
        ],
      },
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const pool = searchParams.get("pool") || "STONK/SOL";
    const reserveUsd = Number(searchParams.get("reserve")) || 500000;
    const orderUsd = Number(searchParams.get("orderUsd")) || 1000;
    const body = (await req.json()) as { account?: string };

    if (!body.account) {
      return NextResponse.json(
        { error: "Missing Solana account public key." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const account = new PublicKey(body.account);
    const impactPct = computeAmmPriceImpactPct(orderUsd, reserveUsd);
    const maxSafe = computeMaxSafeOrderUsd(reserveUsd, 1);

    const memoText = JSON.stringify({
      app: "TailScope",
      pool,
      reserveUsd: Math.round(reserveUsd),
      orderUsd: Math.round(orderUsd),
      estImpactPct: Number(impactPct.toFixed(3)),
      max1PctOrderUsd: Math.round(maxSafe),
      source: "CoinGecko API",
      ts: new Date().toISOString(),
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
        message: `TailScope Risk Check (${pool}): $${Math.round(
          orderUsd
        ).toLocaleString("en-US")} order = ~${impactPct.toFixed(
          2
        )}% AMM impact.`,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to build Solana Action transaction",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
