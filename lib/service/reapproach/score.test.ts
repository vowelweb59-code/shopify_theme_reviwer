import { describe, expect, it } from "vitest";
import { monthsBetween, rankProspects, scoreProspect, type ClosedProject } from "./score";

const p = (o: Partial<ClosedProject> = {}): ClosedProject => ({
  id: "1",
  name: "A",
  status: "COMPLETED",
  reviewRating: 5,
  valueCents: 300000,
  minutes: 6000,
  lastReport: "2026-09-10",
  ...o,
});

describe("approach again", () => {
  it("counts whole months", () => {
    expect(monthsBetween("2026-09-20", "2026-12-15")).toBe(2);
    expect(monthsBetween("", "2026-12-15")).toBeNull();
  });
  it("drops clients with a 1-2 star review", () => {
    expect(scoreProspect("c", "C", [p({ reviewRating: 2 })], "2026-12-15")).toBeNull();
  });
  it("ranks a recent 5-star large client above a cold unreviewed small one", () => {
    const r = rankProspects(
      [
        { key: "a", name: "Cold", projects: [p({ reviewRating: null, valueCents: 10000, lastReport: "2023-01-01" })], hasOpenProject: false },
        { key: "b", name: "Warm", projects: [p()], hasOpenProject: false },
      ],
      "2026-12-15"
    );
    expect(r.map((x) => x.name)).toEqual(["Warm", "Cold"]);
  });
  it("skips clients that still have a project running", () => {
    expect(rankProspects([{ key: "a", name: "A", projects: [p()], hasOpenProject: true }], "2026-12-15")).toEqual([]);
  });
});
