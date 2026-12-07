// Theme cost against earning (owner 2026-12-07: "a tab that shows the project cost against earning, calculated from the sales period").
// Cost is in INR (salary based, lib/projects/cost.ts); earning is the developer's net share of the sales in USD (Sales page "Net"). The
// two are put in one currency with an exchange rate the person can change.

export type Lines = { build: number; presets: number; updates: number };
export type CostInput = {
  themeId: string;
  name: string;
  live: boolean;
  total: number;
  /** The total split by kind of work: theme build, presets, updates (all of them count as the theme's cost). */
  lines: Lines;
  /** Hours of people with no salary entered, and days entered by hand with no person: worked but not priced. */
  unpricedHours: number;
  fixedDays: number;
  byMonth: { month: string; cost: number }[];
  monthLines: (Lines & { month: string })[];
};
export type EarnInput = { themeId: string; themeName: string; month: string; net: number };
export type CostBasis = "all" | "period";

export type CostVsEarningRow = {
  themeId: string;
  name: string;
  live: boolean;
  /** Cost in INR: all time, or only the months of the sales period. */
  costInr: number;
  costUsd: number;
  /** Cost in USD by kind of work, for the same basis as costUsd. */
  linesUsd: Lines;
  unpricedHours: number;
  fixedDays: number;
  earnedUsd: number;
  resultUsd: number;
  /** Earned / cost, as a percentage; null with no cost. */
  returnPct: number | null;
  state: "paid_back" | "not_yet" | "no_cost" | "no_sales";
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const inRange = (month: string, from: string | null, to: string | null) => (!from || month >= from) && (!to || month <= to);

export function costVsEarning(
  costs: CostInput[],
  earnings: EarnInput[],
  opts: { from: string | null; to: string | null; inrPerUsd: number; basis: CostBasis }
): CostVsEarningRow[] {
  const rate = opts.inrPerUsd > 0 ? opts.inrPerUsd : 1;
  const earned = new Map<string, { name: string; net: number }>();
  for (const e of earnings) {
    if (!inRange(e.month, opts.from, opts.to)) continue;
    const cur = earned.get(e.themeId) ?? { name: e.themeName, net: 0 };
    cur.net += e.net;
    earned.set(e.themeId, cur);
  }
  const costById = new Map(costs.map((c) => [c.themeId, c]));
  const ids = new Set([...costById.keys(), ...earned.keys()]);
  const rows: CostVsEarningRow[] = [];
  for (const id of ids) {
    const c = costById.get(id);
    const costInr = !c ? 0 : opts.basis === "all" ? c.total : c.byMonth.filter((m) => inRange(m.month, opts.from, opts.to)).reduce((n, m) => n + m.cost, 0);
    const earnedUsd = round2(earned.get(id)?.net ?? 0);
    const costUsd = round2(costInr / rate);
    const lineInr: Lines = !c
      ? { build: 0, presets: 0, updates: 0 }
      : opts.basis === "all"
        ? c.lines
        : c.monthLines
            .filter((m) => inRange(m.month, opts.from, opts.to))
            .reduce((n, m) => ({ build: n.build + m.build, presets: n.presets + m.presets, updates: n.updates + m.updates }), {
              build: 0,
              presets: 0,
              updates: 0,
            });
    if (costInr === 0 && earnedUsd === 0) continue;
    rows.push({
      themeId: id,
      name: c?.name ?? earned.get(id)?.name ?? "Theme",
      live: c?.live ?? true,
      costInr: Math.round(costInr),
      costUsd,
      linesUsd: { build: round2(lineInr.build / rate), presets: round2(lineInr.presets / rate), updates: round2(lineInr.updates / rate) },
      unpricedHours: c?.unpricedHours ?? 0,
      fixedDays: c?.fixedDays ?? 0,
      earnedUsd,
      resultUsd: round2(earnedUsd - costUsd),
      returnPct: costUsd > 0 ? Math.round((earnedUsd / costUsd) * 100) : null,
      state: costInr === 0 ? "no_cost" : earnedUsd === 0 ? "no_sales" : earnedUsd >= costUsd ? "paid_back" : "not_yet",
    });
  }
  return rows.sort((a, b) => b.resultUsd - a.resultUsd || a.name.localeCompare(b.name));
}

export function totalRow(rows: CostVsEarningRow[]) {
  const costInr = rows.reduce((n, r) => n + r.costInr, 0);
  const costUsd = round2(rows.reduce((n, r) => n + r.costUsd, 0));
  const earnedUsd = round2(rows.reduce((n, r) => n + r.earnedUsd, 0));
  return { costInr, costUsd, earnedUsd, resultUsd: round2(earnedUsd - costUsd), returnPct: costUsd > 0 ? Math.round((earnedUsd / costUsd) * 100) : null };
}
