import { describe, expect, it } from "vitest";
import { accountInfoFromRows, accountsFromSheetRows } from "./sheetSpend";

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

describe("accountInfoFromRows", () => {
  it("reads lifetime spend and balance, with no balance for an automatic-payments account", () => {
    const r = accountInfoFromRows([
      ["Account", "Currency", "Lifetime spend", "Balance", "Balance note", "Updated"],
      ["Main", "USD", 12345.6, 250.5, "Spending limit minus served", "2026-12-10"],
      ["India", "INR", 98000, "", "Automatic payments: no balance", "2026-12-10"],
      ["", "", "", "", "", ""],
    ]);
    expect(r).toEqual([
      {
        account: "Main",
        currency: "USD",
        lifetime: 12345.6,
        balance: 250.5,
        note: "Spending limit minus served",
        updated: "2026-12-10",
        monthSpend: null,
        monthBudget: null,
      },
      {
        account: "India",
        currency: "INR",
        lifetime: 98000,
        balance: null,
        note: "Automatic payments: no balance",
        updated: "2026-12-10",
        monthSpend: null,
        monthBudget: null,
      },
    ]);
  });

  it("returns nothing for a tab without the header", () => {
    expect(accountInfoFromRows([["x"]])).toEqual([]);
  });
});

describe("accountInfoFromRows with this month's spend and budget", () => {
  it("reads the two newer columns when the script writes them", () => {
    const [a] = accountInfoFromRows([
      ["Account", "Currency", "Lifetime spend", "Balance", "Balance note", "Updated", "This month spend", "This month budget"],
      ["Main", "USD", 1000, "", "Automatic payments: no balance", "2026-12-11", 310.5, 1860],
    ]);
    expect(a).toMatchObject({ monthSpend: 310.5, monthBudget: 1860, balance: null });
  });
});
