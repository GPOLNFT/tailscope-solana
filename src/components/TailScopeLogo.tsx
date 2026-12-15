import React from "react";

export function TailScopeLogo() {
  return (
    <div className="flex items-center gap-3 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className="h-11 w-11 shrink-0 drop-shadow-[0_0_14px_rgba(16,185,129,0.32)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="tailScopeMark"
            x1="8"
            y1="8"
            x2="56"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="#0c151f" />
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          stroke="url(#tailScopeMark)"
          strokeOpacity="0.45"
          strokeWidth="2"
        />
        <circle
          cx="30"
          cy="32"
          r="16"
          stroke="url(#tailScopeMark)"
          strokeWidth="3"
          strokeDasharray="68 18"
        />
        <path
          d="M18 39C23 39 24 27 30 27C35 27 36 33 41 24C43 20 47 18 50 18"
          stroke="url(#tailScopeMark)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="50" cy="18" r="3.2" fill="#34d399" />
      </svg>

      <div>
        <div className="flex items-center gap-2.5 leading-none">
          <span className="font-bold tracking-tight text-xl sm:text-2xl text-white">
            Tail<span className="text-emerald-400">Scope</span>
          </span>
          <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/12 text-emerald-300 border border-emerald-500/30">
            Solana Quant Terminal
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-1 hidden md:block">
          LP Reality Backtester · Swap Execution Auditor · RWA Risk Sizing
        </p>
      </div>
    </div>
  );
}
