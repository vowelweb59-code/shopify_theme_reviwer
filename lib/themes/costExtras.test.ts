import { describe, expect, it } from "vitest";
import { costExtras, firstSaleMonths } from "./costExtras";

const sales = [
  { themeId: "a", month: "2026-01", netSales: 10 },
  { themeId: "a", month: "2026-02", netSales: 4 },
  { themeId: "a", month: "2026-03", netSales: -1 },
  { themeId: "b", month: "2026-02", netSales: 5 },
  { themeId: "b", month: "2026-03", netSales: 5 },
];
const base = { sales, adSpend: [], adsManagerThemeIds: new Set<string>(), adsManagerMonthlyUsd: 0, commissionPerSaleUsd: 0, from: null, to: null };

describe("costExtras", () => {
  it("finds each theme's first month with sales", () => {
    expect([...firstSaleMonths(sales)]).toEqual([
      ["a", "2026-01"],
      ["b", "2026-02"],
    ]);
  });
  it("commission skips the first month of each theme and subtracts refunds", () => {
    const x = costExtras({ ...base, commissionPerSaleUsd: 10 });
    expect(x.get("a")).toMatchObject({ commissionSales: 3, commissionUsd: 30 });
    expect(x.get("b")).toMatchObject({ commissionSales: 5, commissionUsd: 50 });
  });
  it("the first month is judged over all sales, not the chosen period", () => {
    const x = costExtras({ ...base, commissionPerSaleUsd: 10, from: "2026-01", to: "2026-02" });
    expect(x.get("a")!.commissionUsd).toBe(40); // Jan is a's first month, Feb counts
    expect(x.get("b")).toBeUndefined(); // Feb is the first month of b
  });
  it("splits the ads manager's month by ad spend over their themes", () => {
    const x = costExtras({
      ...base,
      adsManagerThemeIds: new Set(["a", "b"]),
      adsManagerMonthlyUsd: 60,
      adSpend: [
        { themeId: "a", month: "2026-02", usd: 100 },
        { themeId: "b", month: "2026-02", usd: 200 },
      ],
      from: "2026-02",
      to: "2026-02",
    });
    expect(x.get("a")).toMatchObject({ adsUsd: 100, adsManagerUsd: 20 });
    expect(x.get("b")).toMatchObject({ adsUsd: 200, adsManagerUsd: 40 });
  });
  it("splits equally over the themes that sold when no ad spend is recorded, and ignores other themes", () => {
    const x = costExtras({ ...base, adsManagerThemeIds: new Set(["a", "b"]), adsManagerMonthlyUsd: 60, from: "2026-02", to: "2026-02" });
    expect(x.get("a")!.adsManagerUsd).toBe(30);
    expect(x.get("b")!.adsManagerUsd).toBe(30);
    expect(costExtras({ ...base, adsManagerThemeIds: new Set(["a"]), adsManagerMonthlyUsd: 60, from: "2026-02", to: "2026-02" }).get("b")).toBeUndefined();
  });
});

describe("costExtras with a rate for each month", () => {
  it("converts the ads manager's pay and the commission at each month's rate", () => {
    const rate = (m: string) => (m === "2026-02" ? 2 : 1);
    const x = costExtras({
      ...base,
      adsManagerThemeIds: new Set(["a"]),
      adsManagerMonthlyUsd: (m) => 100 / rate(m),
      commissionPerSaleUsd: (m) => 10 / rate(m),
      from: "2026-02",
      to: "2026-03",
    });
    const a = x.get("a")!;
    // Pay of 100: Feb at rate 2 = 50, Mar at rate 1 = 100 (the months the theme sold in, in the period).
    expect(a.adsManagerUsd).toBe(150);
    // Commission of 10 a sale, not in the first month (Jan): Feb 4 sales at 10/2 = 20, Mar -1 refund at 10/1 = -10.
    expect(a.commissionUsd).toBe(10);
    expect(a.commissionSales).toBe(3);
  });
});
