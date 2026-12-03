import type { ProjectStatus } from "./constants";

// The Deadlines page: one row per project that has a due date. A finished project
// (Live / Completed) has no more use for a deadline, so its date is its last report.
const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_SOON_DAYS = 7;

export const FINISHED_STATUSES: readonly ProjectStatus[] = ["live", "completed"];

// "rejected": turned down and no longer being worked on (owner, 2026-11-13), so it has no deadline and is never overdue.
export type DeadlineState = "finished" | "rejected" | "overdue" | "due_soon" | "on_track" | "no_deadline";

export type DeadlineInfo = {
  /** The date shown: the last report for a finished project, otherwise the deadline set by hand (YYYY-MM-DD). */
  date: string | null;
  source: "last_report" | "set" | null;
  state: DeadlineState;
  /** Open project: days until the deadline (negative = overdue). Null otherwise. */
  daysLeft: number | null;
  /** Finished project with a deadline set: days its last report came after it (0 = on time). Null when there's nothing to compare. */
  lateByDays: number | null;
};

const daysBetween = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS);

export type StageState = "done" | "overdue" | "due_soon" | "on_track" | "none";
export type StageTiming = { state: StageState; daysLeft: number | null };

// A stage is over once the project has moved past it (owner 2026-12-03, stage deadlines in the Timing column): design when the design is
// completed or development has started, development once the theme is uploaded. A rejected project has no stage timing.
const DESIGN_DONE: readonly string[] = ["design_completed", "under_development", "theme_uploaded", "under_review", "error_given", "live", "completed"];
const DEVELOPMENT_DONE: readonly string[] = ["theme_uploaded", "under_review", "error_given", "live", "completed"];

/** How one stage stands against its hand-set deadline; `none` with no deadline (or a rejected project). */
export function stageTiming(input: {
  stage: "design" | "development";
  deadline: string | null;
  status: ProjectStatus | null;
  developmentStarted: boolean;
  today: string;
}): StageTiming {
  if (!input.deadline || input.status === "rejected") return { state: "none", daysLeft: null };
  const done =
    input.status !== null &&
    (input.stage === "design" ? DESIGN_DONE.includes(input.status) || input.developmentStarted : DEVELOPMENT_DONE.includes(input.status));
  if (done) return { state: "done", daysLeft: null };
  const daysLeft = daysBetween(input.today, input.deadline);
  return { state: daysLeft < 0 ? "overdue" : daysLeft <= DUE_SOON_DAYS ? "due_soon" : "on_track", daysLeft };
}

/** Dates are "YYYY-MM-DD" strings; `today` is the day in IST (todayInIst). */
export function deadlineInfo(input: { status: ProjectStatus | null; deadline: string | null; lastReportOn: string | null; today: string }): DeadlineInfo {
  if (input.status === "rejected") return { date: null, source: null, state: "rejected", daysLeft: null, lateByDays: null };
  const finished = input.status !== null && FINISHED_STATUSES.includes(input.status);
  if (finished) {
    if (!input.lastReportOn) return { date: null, source: null, state: "finished", daysLeft: null, lateByDays: null };
    const lateBy = input.deadline ? Math.max(0, daysBetween(input.deadline, input.lastReportOn)) : null;
    return { date: input.lastReportOn, source: "last_report", state: "finished", daysLeft: null, lateByDays: lateBy };
  }
  if (!input.deadline) return { date: null, source: null, state: "no_deadline", daysLeft: null, lateByDays: null };
  const daysLeft = daysBetween(input.today, input.deadline);
  const state: DeadlineState = daysLeft < 0 ? "overdue" : daysLeft <= DUE_SOON_DAYS ? "due_soon" : "on_track";
  return { date: input.deadline, source: "set", state, daysLeft, lateByDays: null };
}
