"use client";

import React, { useMemo, useState } from "react";
import type { LpTimelinePoint } from "@/lib/types";
import { formatPct, formatUsd } from "@/lib/format";

interface Props {
  timeline: LpTimelinePoint[];
  capitalUsd: number;
}

export function LpComparisonChart({ timeline, capitalUsd }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 270;
  const pad = { top: 20, right: 20, bottom: 32, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const bounds = useMemo(() => {
    if (timeline.length === 0) {
      return { minY: 0, maxY: 100 };
    }
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const pt of timeline) {
      minY = Math.min(minY, pt.hodlValueUsd, pt.netLpValueUsd, pt.lpValueWithoutFeesUsd);
      maxY = Math.max(maxY, pt.hodlValueUsd, pt.netLpValueUsd, pt.lpValueWithoutFeesUsd);
    }
    const span = Math.max(10, maxY - minY);
    return {
      minY: Math.max(0, minY - span * 0.1),
      maxY: maxY + span * 0.1,
    };
  }, [timeline]);

  if (timeline.length < 2) {
    return (
      <div className="h-[270px] flex items-center justify-center text-sm text-slate-400 border border-[#1b2735] rounded-xl bg-[#0a0f14]">
        Insufficient OHLCV candles to render backtest curve.
      </div>
    );
  }

  const getX = (i: number) =>
    pad.left + (i / Math.max(1, timeline.length - 1)) * plotW;
  const getY = (val: number) =>
    pad.top +
    plotH -
    ((val - bounds.minY) / Math.max(1e-6, bounds.maxY - bounds.minY)) * plotH;

  const buildPath = (accessor: (pt: LpTimelinePoint) => number) =>
    timeline
      .map((pt, i) => `${i === 0 ? "M" : "L"}${getX(i).toFixed(1)},${getY(accessor(pt)).toFixed(1)}`)
      .join(" ");

  const lpPath = buildPath((p) => p.netLpValueUsd);
  const hodlPath = buildPath((p) => p.hodlValueUsd);
  const lpNoFeePath = buildPath((p) => p.lpValueWithoutFeesUsd);
  const lpAreaPath = `${lpPath} L${getX(timeline.length - 1).toFixed(1)},${(
    pad.top + plotH
  ).toFixed(1)} L${getX(0).toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

  const activePoint =
    hoverIdx !== null ? timeline[hoverIdx] : timeline[timeline.length - 1];
  const activeIdx = hoverIdx !== null ? hoverIdx : timeline.length - 1;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (t) => bounds.minY + t * (bounds.maxY - bounds.minY)
  );

  return (
    <div className="rounded-xl border border-[#1b2735] bg-[#0a0f14] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
            <span className="h-2 w-4 rounded-full bg-emerald-400" />
            Net LP Value (Est. Fees - IL)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-sky-400" />
            50/50 HODL Benchmark
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300/80">
            <span className="h-0.5 w-4 border-t border-dotted border-amber-400" />
            LP Excl. Fees (IL Drag)
          </span>
        </div>

        <div className="text-xs font-mono text-slate-300 tabular-nums">
          {activePoint.dateLabel} · Net LP:{" "}
          <span className="text-emerald-400 font-semibold">
            {formatUsd(activePoint.netLpValueUsd)}
          </span>{" "}
          vs HODL:{" "}
          <span className="text-sky-300">{formatUsd(activePoint.hodlValueUsd)}</span>{" "}
          (IL: {formatPct(activePoint.impermanentLossPct)})
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[340px] select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width - pad.left;
            const ratio = Math.max(0, Math.min(1, relX / plotW));
            setHoverIdx(Math.round(ratio * (timeline.length - 1)));
          }}
        >
          <defs>
            <linearGradient id="lpAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Out of range warning bands */}
          {timeline.map((pt, i) => {
            if (pt.inRange) return null;
            const segW = plotW / Math.max(1, timeline.length - 1);
            return (
              <rect
                key={pt.timestamp}
                x={Math.max(pad.left, getX(i) - segW / 2)}
                y={pad.top}
                width={segW}
                height={plotH}
                fill="rgba(244, 63, 94, 0.08)"
              />
            );
          })}

          {/* Horizontal Grid + Y labels */}
          {yTicks.map((val, i) => {
            const y = getY(val);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#172230"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {formatUsd(val, val >= 10_000)}
                </text>
              </g>
            );
          })}

          {/* Capital baseline */}
          {capitalUsd >= bounds.minY && capitalUsd <= bounds.maxY && (
            <line
              x1={pad.left}
              y1={getY(capitalUsd)}
              x2={width - pad.right}
              y2={getY(capitalUsd)}
              stroke="#334155"
              strokeDasharray="2 4"
              strokeWidth="1"
            />
          )}

          {/* Area & Lines */}
          <path d={lpAreaPath} fill="url(#lpAreaGrad)" />
          <path
            d={lpNoFeePath}
            fill="none"
            stroke="#fbbf24"
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <path
            d={hodlPath}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
          <path d={lpPath} fill="none" stroke="#10b981" strokeWidth="2.5" />

          {/* Hover crosshair */}
          <line
            x1={getX(activeIdx)}
            y1={pad.top}
            x2={getX(activeIdx)}
            y2={pad.top + plotH}
            stroke="#475569"
            strokeDasharray="3 3"
          />
          <circle
            cx={getX(activeIdx)}
            cy={getY(activePoint.netLpValueUsd)}
            r="4.5"
            fill="#10b981"
            stroke="#04130c"
            strokeWidth="2"
          />
          <circle
            cx={getX(activeIdx)}
            cy={getY(activePoint.hodlValueUsd)}
            r="3.5"
            fill="#38bdf8"
          />

          {/* X-axis labels */}
          {[0, Math.floor(timeline.length / 2), timeline.length - 1].map((idx) => (
            <text
              key={idx}
              x={getX(idx)}
              y={height - 8}
              textAnchor={
                idx === 0 ? "start" : idx === timeline.length - 1 ? "end" : "middle"
              }
              className="fill-slate-400 text-[10px] font-mono"
            >
              {timeline[idx]?.dateLabel}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
