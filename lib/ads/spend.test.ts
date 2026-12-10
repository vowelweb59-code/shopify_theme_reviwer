import { describe, expect, it } from "vitest";
import { rowsFromResults, toUsd, usdRows } from "./spend";

describe("rowsFromResults", () => {
  it("reads month, campaign and micros, dropping empty or malformed rows", () => {
    expect(
      rowsFromResults([
        { campaign: { name: "Dynamic | Search" }, segments: { month: "2026-11-01" }, metrics: { costMicros: "1100500000" } },
        { campaign: { name: "Zeal" }, segments: { month: "2026-11-01" }, metrics: { costMicros: 0 } },
        { campaign: { name: "No month" }, metrics: { costMicros: "5" } },
        { segments: { month: "2026-11-01" }, metrics: { costMicros: "5" } },
      ])
    ).toEqual([{ month: "2026-11", campaign: "Dynamic | Search", costMicros: 1_100_500_000 }]);
  });
});

describe("toUsd / usdRows", () => {
  const rateFor = (m: string) => (m === "2026-11" ? 94 : 86);

  it("keeps USD, converts INR at the month's rate, and refuses other currencies", () => {
    expect(toUsd(1_100_500_000, "USD", "2026-11", rateFor)).toBe(1100.5);
    expect(toUsd(9_400_000_000, "INR", "2026-11", rateFor)).toBe(100);
    expect(toUsd(1_000_000, "EUR", "2026-11", rateFor)).toBeNull();
  });

  it("lists an account in a foreign currency as skipped and leaves its rows out", () => {
    const r = usdRows(
      [
        { accountId: "1", accountName: "Main", currency: "INR", rows: [{ month: "2026-11", campaign: "Dynamic", costMicros: 9_400_000_000 }] },
        { accountId: "2", accountName: "EU", currency: "EUR", rows: [{ month: "2026-11", campaign: "Zeal", costMicros: 5_000_000 }] },
      ],
      rateFor
    );
    expect(r.rows).toEqual([{ month: "2026-11", campaign: "Dynamic", cost: 100 }]);
    expect(r.skipped).toEqual([{ account: "EU", currency: "EUR" }]);
  });
});
