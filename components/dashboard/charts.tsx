"use client";

import { useId, useState } from "react";

/**
 * Small SVG charts for the dashboard. No chart library: these are three
 * shapes, drawn in the theme's accent tokens so they follow light/dark and
 * the brand without a colour named here.
 *
 * Geometry lives in a 0–100 viewBox stretched to the container; labels and
 * tooltips are HTML positioned by percentage, so text never stretches.
 */

type Pt = [number, number];

/**
 * Smooth path through points using monotone cubic interpolation
 * (Fritsch–Carlson): the curve never overshoots the data, so a peak is drawn
 * at its true height and a flat run stays flat.
 */
function smooth(points: Pt[], _maxY?: number): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M${points[0][0]},${points[0][1]}`;
  const dx: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1][0] - points[i][0];
    m[i] = dx[i] === 0 ? 0 : (points[i + 1][1] - points[i][1]) / dx[i];
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    t[i] = m[i - 1] * m[i] <= 0
      ? 0
      : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  }
  t[n - 1] = m[n - 2];
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = dx[i] / 3;
    d += ` C${x0 + h},${y0 + t[i] * h} ${x1 - h},${y1 - t[i + 1] * h} ${x1},${y1}`;
  }
  return d;
}

function toPoints(values: number[], max: number, w: number, h: number, pad = 2): Pt[] {
  const n = values.length;
  return values.map((v, i) => [
    n === 1 ? w / 2 : (i / (n - 1)) * w,
    h - pad - (max > 0 ? (v / max) * (h - pad * 2) : 0),
  ]);
}

/** A tiny trend line with a fading fill — for KPI cards. */
export function Sparkline({
  values,
  className = "",
  tone = "accent",
}: {
  values: number[];
  className?: string;
  tone?: "accent" | "ok" | "danger";
}) {
  const id = useId().replace(/:/g, "");
  const W = 100, H = 32;
  const max = Math.max(1, ...values);
  const pts = toPoints(values, max, W, H, 3);
  const line = smooth(pts, H);
  const area = `${line} L${W},${H} L0,${H} Z`;
  const color =
    tone === "ok" ? "var(--ok)" : tone === "danger" ? "var(--danger)" : "rgb(var(--accent-rgb))";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`overflow-visible ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`sf${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.35 }} />
          <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sf${id})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        style={{ filter: `drop-shadow(0 0 4px ${color})` }}
      />
    </svg>
  );
}

export interface TrendPoint {
  label: string;
  a: number;
  b: number;
}

/**
 * Two series over time with a hover readout. `a` is drawn in the accent,
 * `b` in the second aurora hue.
 */
export function AreaTrend({
  points,
  aLabel,
  bLabel,
  height = 240,
}: {
  points: TrendPoint[];
  aLabel: string;
  bLabel: string;
  height?: number;
}) {
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const W = 100, H = 100;
  const rawMax = Math.max(1, ...points.flatMap((p) => [p.a, p.b]));
  const step = niceStep(rawMax / 4);
  // ~10% headroom so a peak never sits on the top edge.
  const max = Math.ceil((rawMax * 1.1) / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step).reverse();

  const ptsA = toPoints(points.map((p) => p.a), max, W, H, 0);
  const ptsB = toPoints(points.map((p) => p.b), max, W, H, 0);
  const lineA = smooth(ptsA, H);
  const lineB = smooth(ptsB, H);
  const n = points.length;
  const xPct = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100);

  return (
    <div className="flex gap-3">
      {/* y axis */}
      <div className="flex flex-col justify-between text-[11px] text-gray-400 tabular-nums py-0 -mt-1.5" style={{ height }}>
        {ticks.map((t) => <span key={t} className="leading-none">{t}</span>)}
      </div>

      <div className="relative flex-1 min-w-0">
        <div className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
          {/* gridlines */}
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {ticks.map((t) => <div key={t} className="h-px bg-gray-100" />)}
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`ga${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: "rgb(var(--accent-rgb))", stopOpacity: 0.32 }} />
                <stop offset="100%" style={{ stopColor: "rgb(var(--accent-rgb))", stopOpacity: 0 }} />
              </linearGradient>
              <linearGradient id={`gb${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: "rgb(var(--accent-2-rgb))", stopOpacity: 0.22 }} />
                <stop offset="100%" style={{ stopColor: "rgb(var(--accent-2-rgb))", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <path d={`${lineB} L${W},${H} L0,${H} Z`} fill={`url(#gb${id})`} />
            <path d={`${lineA} L${W},${H} L0,${H} Z`} fill={`url(#ga${id})`} />
            <path d={lineB} fill="none" stroke="rgb(var(--accent-2-rgb))" strokeWidth={2} vectorEffect="non-scaling-stroke"
              strokeDasharray="0" style={{ filter: "drop-shadow(0 0 5px rgb(var(--accent-2-rgb) / 0.7))" }} />
            <path d={lineA} fill="none" stroke="rgb(var(--accent-rgb))" strokeWidth={2.5} vectorEffect="non-scaling-stroke"
              style={{ filter: "drop-shadow(0 0 6px rgb(var(--accent-rgb) / 0.8))" }} />
          </svg>

          {/* hover columns */}
          <div className="absolute inset-0 flex">
            {points.map((p, i) => (
              <div key={p.label} className="flex-1 h-full" onMouseEnter={() => setHover(i)} />
            ))}
          </div>

          {hover !== null && (
            <>
              <div className="absolute top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-indigo-400/60 to-transparent pointer-events-none"
                style={{ left: `${xPct(hover)}%` }} />
              {[{ v: points[hover].a, c: "var(--accent)" }, { v: points[hover].b, c: "rgb(var(--accent-2-rgb))" }].map((d, k) => (
                <span key={k} className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2 pointer-events-none"
                  style={{ left: `${xPct(hover)}%`, top: `${100 - (d.v / max) * 100}%`, borderColor: d.c, background: "var(--ui-surface-solid)", boxShadow: `0 0 12px ${d.c}` }} />
              ))}
              <div
                className="absolute z-10 -translate-x-1/2 -translate-y-full glass-strong rounded-xl px-3 py-2 text-xs pointer-events-none whitespace-nowrap"
                style={{ left: `${Math.min(88, Math.max(12, xPct(hover)))}%`, top: `${Math.max(8, 100 - (Math.max(points[hover].a, points[hover].b) / max) * 100) - 4}%` }}
              >
                <p className="font-semibold text-gray-900 mb-1">{points[hover].label}</p>
                <p className="flex items-center gap-2 text-gray-600"><span className="w-2 h-2 rounded-full accent-dot" />{aLabel}<span className="ml-auto pl-3 font-semibold text-gray-900 tabular-nums">{points[hover].a}</span></p>
                <p className="flex items-center gap-2 text-gray-600"><span className="w-2 h-2 rounded-full" style={{ background: "rgb(var(--accent-2-rgb))" }} />{bLabel}<span className="ml-auto pl-3 font-semibold text-gray-900 tabular-nums">{points[hover].b}</span></p>
              </div>
            </>
          )}
        </div>

        {/* x axis — each label sits under its own point */}
        <div className="relative h-4 mt-2 text-[11px] text-gray-400">
          {points.map((p, i) => {
            const edge = i === 0 ? "translate-x-0" : i === n - 1 ? "-translate-x-full" : "-translate-x-1/2";
            return (
              <span
                key={p.label}
                className={`absolute top-0 whitespace-nowrap ${edge} ${(n - 1 - i) % 3 !== 0 ? "hidden sm:inline" : ""}`}
                style={{ left: `${xPct(i)}%` }}
              >
                {p.label}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function niceStep(raw: number): number {
  if (raw <= 1) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

/** A ring of segments with a centre readout. */
export function Donut({
  segments,
  size = 168,
  thickness = 14,
  children,
}: {
  segments: DonutSegment[];
  size?: number;
  thickness?: number;
  children?: React.ReactNode;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && segments.filter((s) => s.value > 0).length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={thickness} style={{ stroke: "var(--ui-tint-2)" }} />
        {total > 0 && segments.map((s) => {
          if (s.value <= 0) return null;
          const len = (s.value / total) * c;
          const dash = Math.max(0.01, len - gap);
          const el = (
            <circle
              key={s.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={thickness}
              strokeLinecap="butt"
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-offset}
              style={{ stroke: s.color, filter: `drop-shadow(0 0 6px ${s.color})`, transition: "stroke-dasharray 600ms ease" }}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
