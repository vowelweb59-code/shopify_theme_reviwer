"use client";

import type { MonthMatrixRow } from "@/lib/sales/aggregate";
import { formatCount, formatMoney, formatMonth } from "./shared";

// Hand-made SVG / CSS charts for one theme's presets (no chart library in the app): bars, donut and stacked months. The same items feed all
// of them; a chart can show sales (count) or revenue ($).

export type ChartItem = { label: string; sales: number; revenue: number; kind: "preset" | "dropped" | "password" | "closed" | "unallocated" };
export type Metric = "sales" | "revenue";

const PALETTE = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#f97316"];
const OTHER = "#a1a1aa";
const DROPPED_COLOR = "#d97706";
const PASSWORD_COLOR = "#0891b2";
const CLOSED_COLOR = "#a8a29e";
const UNALLOCATED_COLOR = "#52525b";

const value = (i: ChartItem, m: Metric) => (m === "sales" ? i.sales : i.revenue);
const show = (n: number, m: Metric) => (m === "sales" ? formatCount(n) : formatMoney(n));

/** Colours by label so a preset keeps its colour in every chart: presets from the palette, then Other / Dropped / Unallocated fixed. */
function colorOf(items: ChartItem[]): (label: string) => string {
  const presets = items.filter((i) => i.kind === "preset").map((i) => i.label);
  return (label) => {
    const item = items.find((i) => i.label === label);
    if (item?.kind === "dropped") return DROPPED_COLOR;
    if (item?.kind === "password") return PASSWORD_COLOR;
    if (item?.kind === "closed") return CLOSED_COLOR;
    if (item?.kind === "unallocated") return UNALLOCATED_COLOR;
    const idx = presets.indexOf(label);
    return idx >= 0 && idx < PALETTE.length ? PALETTE[idx] : OTHER;
  };
}

/** Horizontal bars, one per preset, in the order given (presets biggest first, then Dropped, then Unallocated). */
export function PresetBars({ items, metric }: { items: ChartItem[]; metric: Metric }) {
  const color = colorOf(items);
  const max = Math.max(1, ...items.map((i) => value(i, metric)));
  const total = items.reduce((n, i) => n + value(i, metric), 0);
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Sales by preset, bars">
      {items.map((i) => {
        const v = value(i, metric);
        return (
          <li key={i.label} className="flex items-center gap-3 text-sm">
            <span className="w-40 shrink-0 truncate text-zinc-700 dark:text-zinc-300" title={i.label}>
              {i.label}
            </span>
            <span className="h-5 min-w-0 flex-1 rounded bg-surface-muted">
              <span className="block h-full rounded" style={{ width: `${Math.max(v > 0 ? 1 : 0, (v / max) * 100)}%`, backgroundColor: color(i.label) }} />
            </span>
            <span className="w-28 shrink-0 text-right tabular-nums">
              <span className="font-medium">{show(v, metric)}</span>
              <span className="ml-1 text-xs text-zinc-500">{total > 0 ? `${((v / total) * 100).toFixed(1)}%` : ""}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Donut of each preset's share; the smallest presets beyond the palette are grouped as "Other presets". */
export function PresetDonut({ items, metric }: { items: ChartItem[]; metric: Metric }) {
  const color = colorOf(items);
  const presets = items.filter((i) => i.kind === "preset");
  const head = presets.slice(0, PALETTE.length);
  const rest = presets.slice(PALETTE.length);
  const slices = [
    ...head,
    ...(rest.length
      ? [
          {
            label: `Other presets (${rest.length})`,
            sales: rest.reduce((n, i) => n + i.sales, 0),
            revenue: rest.reduce((n, i) => n + i.revenue, 0),
            kind: "preset" as const,
          },
        ]
      : []),
    ...items.filter((i) => i.kind !== "preset"),
  ].filter((s) => value(s, metric) > 0);
  const total = slices.reduce((n, s) => n + value(s, metric), 0);
  const R = 44;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 120 120" className="h-48 w-48 shrink-0" role="img" aria-label="Share of sales by preset">
        <circle cx="60" cy="60" r={R} fill="none" stroke="currentColor" className="text-surface-muted" strokeWidth="18" />
        {slices.map((s) => {
          const len = (value(s, metric) / total) * C;
          const el = (
            <circle
              key={s.label}
              cx="60"
              cy="60"
              r={R}
              fill="none"
              stroke={s.label.startsWith("Other presets") ? OTHER : color(s.label)}
              strokeWidth="18"
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 60 60)"
            >
              <title>{`${s.label}: ${show(value(s, metric), metric)} (${((value(s, metric) / total) * 100).toFixed(1)}%)`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
        <text x="60" y="57" textAnchor="middle" className="fill-zinc-900 text-[11px] font-semibold dark:fill-zinc-50">
          {show(total, metric)}
        </text>
        <text x="60" y="70" textAnchor="middle" className="fill-zinc-500 text-[7px]">
          {metric === "sales" ? "sales" : "revenue"}
        </text>
      </svg>
      <ul className="grid min-w-[16rem] flex-1 gap-1 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: s.label.startsWith("Other presets") ? OTHER : color(s.label) }} />
            <span className="min-w-0 flex-1 truncate" title={s.label}>
              {s.label}
            </span>
            <span className="tabular-nums">{show(value(s, metric), metric)}</span>
            <span className="w-12 text-right text-xs tabular-nums text-zinc-500">{((value(s, metric) / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Stacked columns, one per month, each split by preset (top presets by the metric, the rest as Other, plus Dropped and Unallocated). */
export function PresetMonthly({ items, rows, months, metric }: { items: ChartItem[]; rows: MonthMatrixRow[]; months: string[]; metric: Metric }) {
  const color = colorOf(items);
  const shown = [...months].slice(-18);
  const top = new Set(
    items
      .filter((i) => i.kind === "preset")
      .slice(0, PALETTE.length)
      .map((i) => i.label)
  );
  const kindOf = new Map(items.map((i) => [i.label, i.kind]));
  const pick = (r: MonthMatrixRow, m: string) => (metric === "sales" ? (r.byMonth[m]?.netSales ?? 0) : (r.byMonth[m]?.gross ?? 0));

  const segmentsOf = (m: string) => {
    const seg = new Map<string, number>();
    for (const r of rows) {
      const v = pick(r, m);
      if (!v) continue;
      const kind = kindOf.get(r.label);
      const key = kind === "preset" && !top.has(r.label) ? "Other presets" : r.label;
      seg.set(key, (seg.get(key) ?? 0) + v);
    }
    return seg;
  };
  const columns = shown.map((m) => ({ m, seg: segmentsOf(m) }));
  const totals = columns.map((c) => [...c.seg.values()].reduce((n, v) => n + v, 0));
  const max = Math.max(1, ...totals);
  const order = [
    ...items.filter((i) => i.kind === "preset" && top.has(i.label)).map((i) => i.label),
    "Other presets",
    ...items.filter((i) => i.kind !== "preset").map((i) => i.label),
  ];
  const legend = order.filter((l) => columns.some((c) => c.seg.has(l)));
  const colorFor = (l: string) => (l === "Other presets" ? OTHER : color(l));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-56 items-end gap-2 overflow-x-auto pb-1" role="img" aria-label="Monthly sales by preset">
        {columns.map((c, idx) => (
          <div key={c.m} className="flex min-w-[2.5rem] flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] tabular-nums text-zinc-500">{totals[idx] ? show(totals[idx], metric) : ""}</span>
            <div className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(totals[idx] / max) * 170}px` }}>
              {order
                .filter((l) => c.seg.has(l))
                .map((l) => (
                  <div
                    key={l}
                    style={{ height: `${((c.seg.get(l) ?? 0) / Math.max(1, totals[idx])) * 100}%`, backgroundColor: colorFor(l) }}
                    title={`${formatMonth(c.m)} · ${l}: ${show(c.seg.get(l) ?? 0, metric)}`}
                  />
                ))}
            </div>
            <span className="whitespace-nowrap text-[10px] text-zinc-500">{formatMonth(c.m, true)}</span>
          </div>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        {legend.map((l) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: colorFor(l) }} />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}
