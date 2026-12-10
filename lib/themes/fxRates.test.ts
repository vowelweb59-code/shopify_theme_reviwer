import { describe, expect, it } from "vitest";
import { makeRateFor, monthlyRates } from "./fxRates";

describe("monthlyRates", () => {
  const series = { "2026-10-30": 94.95, "2026-11-05": 94.48, "2026-11-06": 93.92, "2026-11-09": 93.93, "2026-12-07": 92.5 };

  it("takes the rate on the 7th, or the last business day before it", () => {
    const r = monthlyRates(series, ["2026-11", "2026-12"]);
    expect(r.get("2026-11")).toEqual({ inrPerUsd: 93.92, date: "2026-11-06" }); // the 7th is a Saturday
    expect(r.get("2026-12")).toEqual({ inrPerUsd: 92.5, date: "2026-12-07" });
  });

  it("gives no rate to a month the series does not reach", () => {
    expect(monthlyRates(series, ["2027-03"]).size).toBe(0);
    expect(monthlyRates(series, ["2026-01"]).size).toBe(0);
  });
});

describe("makeRateFor", () => {
  it("uses the stored month rate and the fallback for any other month or the undated key", () => {
    const f = makeRateFor([{ month: "2026-11", inrPerUsd: 94 }], 86);
    expect(f("2026-11")).toBe(94);
    expect(f("2026-10")).toBe(86);
    expect(f("undated")).toBe(86);
  });

  it("never divides by zero", () => {
    expect(makeRateFor([], 0)("2026-11")).toBe(1);
  });
});
