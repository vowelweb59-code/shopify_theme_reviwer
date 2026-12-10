import { describe, expect, it } from "vitest";
import { accountsFromSheetRows } from "./sheetSpend";

describe("accountsFromSheetRows", () => {
  const rows = [
    ["Month", "Account", "Currency", "Campaign", "Cost"],
    ["2026-10", "Main", "USD", "Dynamic | Search", "100.5"],
    ["2026-11", "Main", "USD", "Dynamic | Search", "$1,200.25"],
    ["Nov 2026", "India", "INR", "Zeal", "9400"],
    ["2026-11", "Main", "USD", "Free clicks", "0"],
    ["", "", "", "", ""],
  ];

  it("groups rows by account and currency, converts cost to micros, and finds the earliest month", () => {
    const r = accountsFromSheetRows(rows);
    expect(r.sinceMonth).toBe("2026-10");
    expect(r.accounts.map((a) => [a.accountName, a.currency, a.rows.length])).toEqual([
      ["Main", "USD", 2],
      ["India", "INR", 1],
    ]);
    expect(r.accounts[0].rows[1]).toEqual({ month: "2026-11", campaign: "Dynamic | Search", costMicros: 1_200_250_000 });
    expect(r.skipped).toBe(1); // the zero-cost row; the blank line is not counted
  });

  it("refuses a sheet without the header", () => {
    expect(() => accountsFromSheetRows([["a", "b"]])).toThrow(/header/);
  });
});
