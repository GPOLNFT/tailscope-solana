"use client";

import React from "react";
import { ShieldAlert, ShieldCheck, AlertTriangle } from "lucide-react";
import type { TokenSecurityInfo } from "@/lib/types";
import { shortAddress } from "@/lib/format";

export function TokenRiskCard({ info }: { info: TokenSecurityInfo | null }) {
  if (!info) {
    return (
      <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 text-xs text-slate-400">
        Onchain token security metadata unavailable for this pair.
      </div>
    );
  }

  const riskBadgeClass =
    info.riskScore <= 30
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : info.riskScore <= 60
      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
      : "bg-rose-500/15 text-rose-300 border-rose-500/30";

  const dist = info.holderDistribution;

  return (
    <div className="rounded-xl border border-[#1b2735] bg-[#0d131a] p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-400 font-mono">
            Onchain Token Risk Audit
          </div>
          <div className="text-base font-semibold text-white mt-0.5 flex items-center gap-2">
            <span>{info.symbol}</span>
            <span className="text-xs font-mono text-slate-400">
              {shortAddress(info.address)}
            </span>
          </div>
        </div>
        <div
          className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold tabular-nums ${riskBadgeClass}`}
        >
          Risk {info.riskScore}/100
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">GT Score</div>
          <div className="font-mono font-semibold text-slate-100 mt-0.5 tabular-nums">
            {info.gtScore !== null ? `${info.gtScore.toFixed(1)} / 100` : "N/A"}
          </div>
        </div>
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">GT Verified</div>
          <div className="font-mono font-semibold mt-0.5">
            {info.gtVerified ? (
              <span className="text-emerald-400">Verified</span>
            ) : (
              <span className="text-amber-400">Unverified</span>
            )}
          </div>
        </div>
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">Mint Auth</div>
          <div className="font-mono font-semibold mt-0.5 text-slate-100">
            {info.mintAuthority === "no" || !info.mintAuthority
              ? "Disabled"
              : "Active"}
          </div>
        </div>
        <div className="rounded-lg bg-[#090e14] border border-[#18222e] p-2.5">
          <div className="text-slate-400">Freeze Auth</div>
          <div className="font-mono font-semibold mt-0.5 text-slate-100">
            {info.freezeAuthority === "no" || !info.freezeAuthority
              ? "Disabled"
              : "Active"}
          </div>
        </div>
      </div>

      {dist.top10 !== null && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-slate-300 font-mono">
            <span>Holder Supply Concentration</span>
            <span>Top 10: {dist.top10.toFixed(1)}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#090e14] border border-[#1b2735]">
            <div
              style={{ width: `${Math.min(100, dist.top10)}%` }}
              className="bg-rose-400/80"
              title={`Top 10: ${dist.top10.toFixed(1)}%`}
            />
            {dist.next10 !== null && (
              <div
                style={{ width: `${Math.min(100, dist.next10)}%` }}
                className="bg-amber-400/80"
                title={`11-20: ${dist.next10.toFixed(1)}%`}
              />
            )}
            {dist.next20 !== null && (
              <div
                style={{ width: `${Math.min(100, dist.next20)}%` }}
                className="bg-sky-400/75"
                title={`21-40: ${dist.next20.toFixed(1)}%`}
              />
            )}
            {dist.rest !== null && (
              <div
                style={{ width: `${Math.min(100, dist.rest)}%` }}
                className="bg-emerald-500/75"
                title={`Rest: ${dist.rest.toFixed(1)}%`}
              />
            )}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        {info.riskFlags.map((flag, idx) => (
          <div
            key={idx}
            className="flex items-start gap-2 text-xs rounded-lg bg-[#090e14] border border-[#18222e] px-2.5 py-2"
          >
            {flag.severity === "high" ? (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : flag.severity === "medium" ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-medium text-slate-200">{flag.label}</div>
              <div className="text-slate-400">{flag.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
