"use client";

import React, { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  FileSignature,
  Shield,
  Zap,
} from "lucide-react";
import { computeAmmPriceImpactPct, computeMaxSafeOrderUsd } from "@/lib/math";
import { formatUsd } from "@/lib/format";
import type { PoolSummary } from "@/lib/types";

export function OrderImpactSimulator({ pool }: { pool: PoolSummary }) {
  const { publicKey, signTransaction, sendTransaction, signMessage } = useWallet();
  const { connection } = useConnection();
  const [orderUsd, setOrderUsd] = useState<number>(2500);
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);

  const safe1Pct = computeMaxSafeOrderUsd(pool.reserveUsd, 1);
  const safe25Pct = computeMaxSafeOrderUsd(pool.reserveUsd, 2.5);
  const impactPct = computeAmmPriceImpactPct(orderUsd, pool.reserveUsd);
  const impactDollarCost = (orderUsd * impactPct) / 100;

  const impactColor =
    impactPct <= 1
      ? "text-emerald-400"
      : impactPct <= 2.5
      ? "text-amber-300"
      : "text-rose-400";

  const jupiterUrl = `https://jup.ag/swap?sell=${pool.quoteTokenAddress}&buy=${pool.baseTokenAddress}`;

  async function handleSolanaAttest() {
    if (!publicKey) {
      setTxError(
        "Connect a Solana wallet in the top-right first (optional — all analytics work without connecting)."
      );
      return;
    }
    setBusy(true);
    setTxError(null);
    setTxStatus("Building Solana Action Memo transaction...");
    setTxSig(null);

    try {
      const res = await fetch(
        `/api/actions/safe-swap?poolAddress=${encodeURIComponent(
          pool.address
        )}&orderUsd=${Math.round(orderUsd)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account: publicKey.toBase58() }),
        }
      );
      const data = (await res.json()) as {
        transaction?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.transaction) {
        throw new Error(data.error || "Failed to construct transaction");
      }

      const rawTx = Buffer.from(data.transaction, "base64");
      const tx = Transaction.from(rawTx);

      if (sendTransaction) {
        setTxStatus("Awaiting wallet signature...");
        const signature = await sendTransaction(tx, connection);
        setTxSig(signature);
        setTxStatus("Onchain Solana risk attestation submitted.");
      } else if (signTransaction) {
        setTxStatus("Signing transaction...");
        await signTransaction(tx);
        setTxStatus("Signed locally in wallet.");
      }
    } catch (err) {
      setTxError(
        err instanceof Error ? err.message : "Transaction cancelled or failed"
      );
      setTxStatus(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignReceipt() {
    if (!publicKey || !signMessage) {
      setTxError(
        "Connect a Solana wallet that supports message signing to generate a gasless receipt."
      );
      return;
    }
    setBusy(true);
    setTxError(null);
    setTxSig(null);
    setTxStatus("Awaiting gasless message signature...");

    try {
      const receipt = `TailScope Pre-Trade Risk Receipt\nPool: ${pool.name}\nReserve: $${Math.round(
        pool.reserveUsd
      ).toLocaleString("en-US")}\nPlanned Order: $${Math.round(orderUsd).toLocaleString(
        "en-US"
      )}\nEst. AMM Impact: ${impactPct.toFixed(2)}%\nSafe <=1% Cap: $${Math.round(
        safe1Pct
      ).toLocaleString("en-US")}\nSource: CoinGecko API\nTimestamp: ${new Date().toISOString()}`;
      const sigBytes = await signMessage(new TextEncoder().encode(receipt));
      const shortSig = Buffer.from(sigBytes).toString("hex").slice(0, 18);
      setTxStatus(`Gasless Risk Receipt signed (${shortSig}...).`);
    } catch (err) {
      setTxError(
        err instanceof Error ? err.message : "Message signing cancelled"
      );
      setTxStatus(null);
    } finally {
      setBusy(false);
    }
  }

  function handleCopyBlink() {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const blinkUrl = `${origin}/api/actions/safe-swap?poolAddress=${encodeURIComponent(
      pool.address
    )}`;
    navigator.clipboard?.writeText(blinkUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2000);
  }

  return (
    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-300">
            Pre-Trade Liquidity Sizing &amp; Solana Execution
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Pool Reserve:{" "}
            <span className="font-mono font-semibold text-white">
              {formatUsd(pool.reserveUsd, true)}
            </span>{" "}
            <span className="uppercase text-slate-500">({pool.dex})</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOrderUsd(Math.max(50, Math.round(safe1Pct)))}
          className="whitespace-nowrap shrink-0 text-xs font-mono px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition"
        >
          Snap to 1% Safe Cap
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="order-usd-input" className="text-slate-300">
            Planned Order Size (USD)
          </label>
          <input
            id="order-usd-input"
            type="number"
            min={10}
            max={500000}
            value={orderUsd}
            onChange={(e) => setOrderUsd(Math.max(10, Number(e.target.value) || 0))}
            className="w-28 bg-[#090e14] border border-[#243244] rounded-md px-2 py-1 text-right font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <input
          type="range"
          aria-label="Planned order size in USD"
          min={100}
          max={Math.max(5000, Math.round(safe25Pct * 3))}
          step={50}
          value={orderUsd}
          onChange={(e) => setOrderUsd(Number(e.target.value))}
          className="w-full accent-emerald-400 cursor-pointer"
        />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">Est. AMM Impact</div>
          <div className={`font-mono font-bold text-sm mt-0.5 tabular-nums ${impactColor}`}>
            {impactPct.toFixed(2)}%
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            ~{formatUsd(impactDollarCost)} drag
          </div>
        </div>
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">Max Size (&le;1% Imp)</div>
          <div className="font-mono font-semibold text-emerald-300 text-sm mt-0.5 tabular-nums">
            {formatUsd(safe1Pct)}
          </div>
          <div className="text-[11px] text-slate-500">Institutional cap</div>
        </div>
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">Max Size (&le;2.5%)</div>
          <div className="font-mono font-semibold text-amber-300 text-sm mt-0.5 tabular-nums">
            {formatUsd(safe25Pct)}
          </div>
          <div className="text-[11px] text-slate-500">Aggressive cap</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <a
          href={jupiterUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14202b] hover:bg-[#1b2b3a] border border-[#27394c] text-xs font-medium text-slate-100 transition"
        >
          <Zap className="w-3.5 h-3.5 text-emerald-400" />
          Route on Jupiter
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
        </a>

        <button
          type="button"
          onClick={handleSolanaAttest}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-medium text-emerald-200 transition disabled:opacity-50"
        >
          <Shield className="w-3.5 h-3.5" />
          {busy ? "Verifying Pool..." : "Sign Verified Risk Snapshot"}
        </button>

        <button
          type="button"
          onClick={handleSignReceipt}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090e14] hover:bg-[#131c26] border border-[#1e2c3b] text-xs text-slate-200 transition disabled:opacity-50"
        >
          <FileSignature className="w-3.5 h-3.5 text-sky-400" />
          Sign Gasless Receipt
        </button>

        <button
          type="button"
          onClick={handleCopyBlink}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090e14] hover:bg-[#131c26] border border-[#1e2c3b] text-xs text-slate-300 transition"
        >
          <Copy className="w-3.5 h-3.5" />
          {copiedBlink ? "Blink URL Copied!" : "Copy Blink URL"}
        </button>
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Constant-product (<code className="text-slate-400">x*y=k</code>) liquidity depth estimate from CoinGecko <code className="text-slate-400">reserve_in_usd</code>; actual CLMM/aggregator fills may vary. Risk Snapshot records a server-verified CoinGecko reserve &amp; impact log via Solana Memo—not a trade execution guarantee.
      </p>

      {txStatus && (
        <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-2.5 font-mono">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <div className="break-all">
            {txStatus}
            {txSig && (
              <a
                href={`https://solscan.io/tx/${txSig}`}
                target="_blank"
                rel="noreferrer"
                className="underline ml-2 text-emerald-200"
              >
                View on Solscan
              </a>
            )}
          </div>
        </div>
      )}

      {txError && (
        <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg p-2.5">
          {txError}
        </div>
      )}
    </div>
  );
}
