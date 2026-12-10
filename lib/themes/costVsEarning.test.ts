import { describe, expect, it } from "vitest";
import { costVsEarning, totalRow } from "./costVsEarning";

const none = { unpricedHours: 0, fixedDays: 0 };
const costs = [
  {
    themeId: "a",
    name: "Adorn",
    live: true,
    total: 86000,
    lines: { build: 43000, presets: 21500, updates: 21500 },
    ...none,
    byMonth: [
      { month: "2026-01", cost: 43000 },
      { month: "2026-03", cost: 43000 },
    ],
    monthLines: [
      { month: "2026-01", build: 43000, presets: 0, updates: 0 },
      { month: "2026-03", build: 0, presets: 21500, updates: 21500 },
    ],
  },
  { themeId: "b", name: "Rare", live: true, total: 0, lines: { build: 0, presets: 0, updates: 0 }, ...none, byMonth: [], monthLines: [] },
];
const earnings = [
  { themeId: "a", themeName: "Adorn", month: "2026-02", net: 600 },
  { themeId: "a", themeName: "Adorn", month: "2026-04", net: 600 },
  { themeId: "b", themeName: "Rare", month: "2026-02", net: 50 },
  { themeId: "c", themeName: "Soft", month: "2026-02", net: 0 },
];

describe("costVsEarning", () => {
  it("compares all-time cost with the earning of the chosen sales period, in USD", () => {
    const rows = costVsEarning(costs, earnings, { from: "2026-02", to: "2026-02", inrPerUsd: 86, basis: "all" });
    const adorn = rows.find((r) => r.name === "Adorn")!;
    expect(adorn).toMatchObject({
      costUsd: 1000,
      earnedUsd: 600,
      resultUsd: -400,
      returnPct: 60,
      state: "not_yet",
      linesUsd: { build: 500, presets: 250, updates: 250 },
    });
    expect(rows.find((r) => r.name === "Rare")!.state).toBe("no_cost");
    expect(rows.find((r) => r.name === "Soft")).toBeUndefined();
  });
  it("can count only the cost worked inside the period", () => {
    const rows = costVsEarning(costs, earnings, { from: "2026-03", to: "2026-04", inrPerUsd: 86, basis: "period" });
    expect(rows.find((r) => r.name === "Adorn")).toMatchObject({
      costUsd: 500,
      earnedUsd: 600,
      state: "paid_back",
      linesUsd: { build: 0, presets: 250, updates: 250 },
    });
  });
  it("totals the rows", () => {
    const rows = costVsEarning(costs, earnings, { from: null, to: null, inrPerUsd: 86, basis: "all" });
    expect(totalRow(rows)).toMatchObject({ costUsd: 1000, earnedUsd: 1250, resultUsd: 250 });
  });
});

describe("costVsEarning with the service team cost", () => {
  it("adds Google Ads and the service team's cost to the total", () => {
    const rows = costVsEarning(costs, earnings, {
      from: "2026-02",
      to: "2026-02",
      inrPerUsd: 86,
      basis: "all",
      extras: new Map([["a", { adsUsd: 100, serviceTeamUsd: 50 }]]),
    });
    expect(rows.find((r) => r.name === "Adorn")).toMatchObject({ costUsd: 1000, adsUsd: 100, serviceTeamUsd: 50, totalUsd: 1150, resultUsd: -550 });
  });
});

describe("costVsEarning with a rate for each month", () => {
  it("converts each month's cost at that month's rate and the undated days at the fallback", () => {
    const rateFor = (m: string) => (m === "2026-01" ? 100 : m === "2026-03" ? 50 : 86);
    const row = costVsEarning(costs, earnings, { from: null, to: null, inrPerUsd: 86, rateFor, basis: "all" }).find((r) => r.name === "Adorn")!;
    // 43000 / 100 + 43000 / 50 = 430 + 860
    expect(row.costUsd).toBe(1290);
    expect(row.linesUsd).toEqual({ build: 430, presets: 430, updates: 430 });
    expect(row.costInr).toBe(86000);
  });
});
