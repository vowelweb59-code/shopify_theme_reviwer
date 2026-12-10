import { describe, expect, it } from "vitest";
import { mapAdsToThemes, parseAdsMoney, parseAdsMonth, parseAdsReport } from "./googleAdsReport";

describe("parseAdsMonth / parseAdsMoney", () => {
  it("reads the month forms a Google Ads export uses", () => {
    expect(parseAdsMonth("2026-12")).toBe("2026-12");
    expect(parseAdsMonth("2026-12-05")).toBe("2026-12");
    expect(parseAdsMonth("Dec 2026")).toBe("2026-12");
    expect(parseAdsMonth("December 2026")).toBe("2026-12");
    expect(parseAdsMonth("Dec 5, 2026")).toBe("2026-12");
    expect(parseAdsMonth("Total: Account")).toBeNull();
    expect(parseAdsMonth("12/05/2026")).toBeNull();
  });

  it("strips currency marks and thousands separators", () => {
    expect(parseAdsMoney("$1,234.50")).toBe(1234.5);
    expect(parseAdsMoney("₹1,23,456")).toBe(123456);
    expect(parseAdsMoney("US$12")).toBe(12);
    expect(parseAdsMoney("--")).toBeNull();
    expect(parseAdsMoney("")).toBeNull();
  });
});

describe("parseAdsReport", () => {
  const grid = [
    ["Campaign report"],
    ["1 November 2026 - 30 November 2026"],
    ["Month", "Campaign", "Clicks", "Cost (USD)"],
    ["2026-11", "Dynamic | Search | US", "10", "$100.50"],
    ["2026-11", "Zeal - Shopping", "5", "50"],
    ["Total: account", "", "15", "150.50"],
  ];

  it("finds the header below the title lines, the currency, and skips the totals line", () => {
    const r = parseAdsReport(grid);
    expect(r.currency).toBe("USD");
    expect(r.rows).toEqual([
      { month: "2026-11", campaign: "Dynamic | Search | US", cost: 100.5 },
      { month: "2026-11", campaign: "Zeal - Shopping", cost: 50 },
    ]);
    expect(r.skipped).toBe(1);
  });

  it("refuses a report with no Cost column or a weekly split", () => {
    expect(() =>
      parseAdsReport([
        ["Month", "Campaign"],
        ["2026-11", "x"],
      ])
    ).toThrow(/header/);
    expect(() =>
      parseAdsReport([
        ["Week", "Campaign", "Cost"],
        ["2026-11-02", "x", "1"],
      ])
    ).toThrow(/Weekly/);
  });
});

describe("mapAdsToThemes", () => {
  const themes = [
    { id: "t1", name: "Dynamic" },
    { id: "t2", name: "Zeal" },
    { id: "t3", name: "Auto" },
  ];

  it("gives a campaign to the one theme whose name is a whole word in it, adding up its months", () => {
    const m = mapAdsToThemes(
      [
        { month: "2026-11", campaign: "Dynamic | Search", cost: 10 },
        { month: "2026-11", campaign: "dynamic remarketing", cost: 5 },
        { month: "2026-12", campaign: "Dynamic | Search", cost: 7 },
      ],
      themes
    );
    expect([...m.byTheme.get("t1")!]).toEqual([
      ["2026-11", 15],
      ["2026-12", 7],
    ]);
    expect(m.unmapped).toEqual([]);
  });

  it("does not match a theme name inside a longer word", () => {
    const m = mapAdsToThemes([{ month: "2026-11", campaign: "Automobile parts", cost: 9 }], themes);
    expect(m.byTheme.size).toBe(0);
    expect(m.unmapped[0]).toMatchObject({ campaign: "Automobile parts", cost: 9 });
  });

  it("leaves campaigns naming no theme or several themes unmapped, with the reason", () => {
    const m = mapAdsToThemes(
      [
        { month: "2026-11", campaign: "Brand search", cost: 3 },
        { month: "2026-11", campaign: "Dynamic vs Zeal", cost: 4 },
      ],
      themes
    );
    expect(m.unmapped.map((u) => [u.campaign, u.reason])).toEqual([
      ["Dynamic vs Zeal", "names several themes (Dynamic, Zeal)"],
      ["Brand search", "no theme name in the campaign name"],
    ]);
  });

  it("lets an explicit mapping win, and rejects an unknown theme", () => {
    const m = mapAdsToThemes([{ month: "2026-11", campaign: "Brand search", cost: 3 }], themes, [["brand", "Zeal"]]);
    expect(m.byTheme.get("t2")!.get("2026-11")).toBe(3);
    expect(() => mapAdsToThemes([], themes, [["x", "Nope"]])).toThrow(/no theme named/);
  });
});
