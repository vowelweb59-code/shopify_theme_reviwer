import { describe, expect, it } from "vitest";
import { combineHealth, noSpaceReason, numberReasons, tagFromText, type HealthNumbers } from "./health";

const base: HealthNumbers = {
  status: "ACTIVE",
  kind: "hourly",
  weeklyLimitMinutes: 20 * 60,
  workableMinutes: null,
  totalMinutes: 100 * 60,
  weekMinutes: [10 * 60, 18 * 60, 17 * 60, 16 * 60, 15 * 60, 14 * 60, 15 * 60],
  lastReportDay: "2026-11-27",
  today: "2026-11-28",
};
const texts = (p: HealthNumbers) => numberReasons(p).map((r) => r.text);

describe("numberReasons", () => {
  it("is quiet for a healthy running project", () => {
    expect(numberReasons(base)).toEqual([]);
  });

  it("flags hours well over the weekly limit, not a few minutes over", () => {
    expect(texts({ ...base, weekMinutes: [23 * 60, ...base.weekMinutes.slice(1)] })[0]).toContain("Over the weekly limit");
    expect(numberReasons({ ...base, weekMinutes: [21 * 60, ...base.weekMinutes.slice(1)] })).toEqual([]);
  });

  it("flags a fixed budget that is used up, and only when there is a cap", () => {
    const fixed = { ...base, kind: "fixed" as const, weeklyLimitMinutes: null, workableMinutes: 40 * 60, totalMinutes: 45 * 60 };
    expect(texts(fixed)[0]).toContain("Fixed budget used up");
    expect(numberReasons({ ...fixed, workableMinutes: null })).toEqual([]);
  });

  it("flags hours falling away against the weeks before, not a small project", () => {
    const falling = { ...base, weekMinutes: [5 * 60, 2 * 60, 3 * 60, 16 * 60, 15 * 60, 14 * 60, 15 * 60] };
    expect(texts(falling).some((t) => t.startsWith("Hours are falling"))).toBe(true);
    const tiny = { ...base, weekMinutes: [0, 0, 0, 60, 60, 60, 60] };
    expect(texts(tiny).some((t) => t.startsWith("Hours are falling"))).toBe(false);
  });

  it("flags a last full week under the weekly quota, and nothing when it was met", () => {
    expect(texts({ ...base, weekMinutes: [10 * 60, 12 * 60, ...base.weekMinutes.slice(2)] }).some((t) => t.startsWith("Short of the weekly quota"))).toBe(true);
    expect(texts({ ...base, weekMinutes: [0, 20 * 60, ...base.weekMinutes.slice(2)] }).some((t) => t.startsWith("Short of"))).toBe(false);
  });

  it("flags a long silence", () => {
    expect(texts({ ...base, lastReportDay: "2026-11-17" }).some((t) => t.includes("No report for 11 days"))).toBe(true);
    expect(texts({ ...base, lastReportDay: "2026-11-19" }).some((t) => t.includes("No report for"))).toBe(false);
  });

  it("has no numeric signals for a project that is on hold or closed", () => {
    expect(numberReasons({ ...base, status: "ON_HOLD", lastReportDay: "2026-01-01" })).toEqual([]);
  });
});

describe("noSpaceReason", () => {
  it("flags a running project taking real hours with no Chat space, not a quiet or held one", () => {
    expect(noSpaceReason("ACTIVE", [3 * 60, 3 * 60])?.tag).toBe("No Chat space");
    expect(noSpaceReason("ACTIVE", [60, 60])).toBeNull();
    expect(noSpaceReason("ON_HOLD", [10 * 60, 10 * 60])).toBeNull();
  });
});

describe("combineHealth", () => {
  it("is red on a red chat judgement or any numeric signal, watch on a mild chat concern", () => {
    expect(combineHealth([{ level: "red", reasons: [{ text: "Client unhappy", threads: "T1" }] }], []).red).toBe(true);
    expect(combineHealth([{ level: "ok", reasons: [] }], [{ kind: "numbers", tag: "Over weekly limit", text: "Over the weekly limit" }]).red).toBe(true);
    const w = combineHealth([{ level: "watch", reasons: [{ text: "Slow replies" }] }], []);
    expect(w).toMatchObject({ red: false, watch: true });
    expect(w.reasons[0]).toMatchObject({ kind: "chat", text: "Slow replies" });
  });

  it("drops Chat reasons about hours falling short: the numbers decide that", () => {
    const h = combineHealth([{ level: "red", reasons: [{ text: "Weekly hours are falling short of the quota" }] }], []);
    expect(h).toEqual({ tags: [], red: false, watch: false, reasons: [] });
    const k = combineHealth([{ level: "red", reasons: [{ text: "Client threatened to leave" }, { text: "Hours below quota" }] }], []);
    expect(k.red).toBe(true);
    expect(k.reasons.map((r) => r.text)).toEqual(["Client threatened to leave"]);
  });

  it("tags each project by its own trouble: Claude's tag, else the wording, numbers have their own", () => {
    const h = combineHealth(
      [{ level: "red", reasons: [{ text: "Google Ads account suspended", tag: "Ads suspended" }, { text: "The client is upset about the delay" }] }],
      [{ kind: "numbers", tag: "Short of quota", text: "Short of the weekly quota" }]
    );
    expect(h.tags).toEqual(["Ads suspended", "Client unhappy", "Short of quota"]);
    expect(tagFromText("Something odd")).toBe("Needs attention");
    expect(tagFromText("Deadline of 9 Nov was missed")).toBe("Deadline missed");
  });

  it("is clean when everything is fine", () => {
    expect(combineHealth([{ level: "ok", reasons: [] }], [])).toEqual({ tags: [], red: false, watch: false, reasons: [] });
  });
});
