import { describe, expect, it } from "vitest";
import { deadlineInfo, stageTiming } from "./deadlines";

const today = "2026-10-29";

describe("deadlineInfo", () => {
  it("uses the last report date for a finished project, whatever deadline was set", () => {
    expect(deadlineInfo({ status: "live", deadline: "2026-10-20", lastReportOn: "2026-10-25", today })).toMatchObject({
      date: "2026-10-25",
      source: "last_report",
      state: "finished",
      lateByDays: 5,
    });
    expect(deadlineInfo({ status: "completed", deadline: "2026-11-01", lastReportOn: "2026-10-25", today })).toMatchObject({
      date: "2026-10-25",
      state: "finished",
      lateByDays: 0,
    });
    expect(deadlineInfo({ status: "live", deadline: null, lastReportOn: "2026-10-25", today })).toMatchObject({ date: "2026-10-25", lateByDays: null });
  });

  it("gives a rejected project no deadline, even one set by hand, and never calls it overdue", () => {
    expect(deadlineInfo({ status: "rejected", deadline: "2026-09-01", lastReportOn: "2026-07-20", today })).toEqual({
      date: null,
      source: null,
      state: "rejected",
      daysLeft: null,
      lateByDays: null,
    });
    expect(deadlineInfo({ status: "rejected", deadline: null, lastReportOn: null, today }).state).toBe("rejected");
  });

  it("has no date for a finished project that never reported", () => {
    expect(deadlineInfo({ status: "live", deadline: "2026-10-20", lastReportOn: null, today })).toMatchObject({ date: null, state: "finished" });
  });

  it("flags an open project as overdue, due soon or on track", () => {
    expect(deadlineInfo({ status: "under_development", deadline: "2026-10-28", lastReportOn: null, today })).toMatchObject({ state: "overdue", daysLeft: -1 });
    expect(deadlineInfo({ status: "under_development", deadline: "2026-10-29", lastReportOn: null, today })).toMatchObject({ state: "due_soon", daysLeft: 0 });
    expect(deadlineInfo({ status: "planning", deadline: "2026-11-05", lastReportOn: null, today })).toMatchObject({ state: "due_soon", daysLeft: 7 });
    expect(deadlineInfo({ status: "planning", deadline: "2026-11-06", lastReportOn: null, today })).toMatchObject({ state: "on_track", daysLeft: 8 });
  });

  it("has no deadline for an open project that was never given one", () => {
    expect(deadlineInfo({ status: "planning", deadline: null, lastReportOn: "2026-10-25", today })).toMatchObject({ date: null, state: "no_deadline" });
  });
});

describe("stageTiming", () => {
  const base = { stage: "design" as const, deadline: "2026-10-25", status: "under_designing" as const, developmentStarted: false, today };
  it("is overdue, due soon or on track while the stage is running", () => {
    expect(stageTiming(base)).toEqual({ state: "overdue", daysLeft: -4 });
    expect(stageTiming({ ...base, deadline: "2026-11-02" })).toEqual({ state: "due_soon", daysLeft: 4 });
    expect(stageTiming({ ...base, deadline: "2026-12-29" }).state).toBe("on_track");
  });
  it("is done once the project has moved past the stage", () => {
    expect(stageTiming({ ...base, status: "under_development" }).state).toBe("done");
    expect(stageTiming({ ...base, developmentStarted: true }).state).toBe("done");
    expect(stageTiming({ ...base, stage: "development", status: "under_development" }).state).toBe("overdue");
    expect(stageTiming({ ...base, stage: "development", status: "theme_uploaded" }).state).toBe("done");
  });
  it("has nothing without a deadline or for a rejected project", () => {
    expect(stageTiming({ ...base, deadline: null }).state).toBe("none");
    expect(stageTiming({ ...base, status: "rejected" }).state).toBe("none");
  });
});
