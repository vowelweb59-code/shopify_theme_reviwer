import { describe, expect, it } from "vitest";
import { costVsEarning, totalRow } from "./costVsEarning";

const costs = [
  {
    themeId: "a",
    name: "Adorn",
    live: true,
    total: 86000,
    byMonth: [
      { month: "2026-01", cost: 43000 },
      { month: "2026-03", cost: 43000 },
    ],
  },
  { themeId: "b", name: "Rare", live: true, total: 0, byMonth: [] },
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
    expect(adorn).toMatchObject({ costUsd: 1000, earnedUsd: 600, resultUsd: -400, returnPct: 60, state: "not_yet" });
    expect(rows.find((r) => r.name === "Rare")!.state).toBe("no_cost");
    expect(rows.find((r) => r.name === "Soft")).toBeUndefined();
  });
  it("can count only the cost worked inside the period", () => {
    const rows = costVsEarning(costs, earnings, { from: "2026-03", to: "2026-04", inrPerUsd: 86, basis: "period" });
    expect(rows.find((r) => r.name === "Adorn")).toMatchObject({ costUsd: 500, earnedUsd: 600, state: "paid_back" });
  });
  it("totals the rows", () => {
    const rows = costVsEarning(costs, earnings, { from: null, to: null, inrPerUsd: 86, basis: "all" });
    expect(totalRow(rows)).toMatchObject({ costUsd: 1000, earnedUsd: 1250, resultUsd: 250 });
  });
});
