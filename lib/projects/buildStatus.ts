import type { ProjectStatus } from "./constants";

// The early stage of a Theme / Preset Design & Development project follows who is reporting on it (owner, 2026-11-14): while only
// designers report, it is Under Designing; once a developer's reports appear, it is Under Development. It applies both ways among the
// three early statuses (Planning, Under Designing, Under Development), so a project set to Under Development by hand that only designers
// have reported on goes back to Under Designing (owner: Velocity). Design Completed is waiting for a developer, so a developer's report
// moves it on to Under Development (owner, 2026-12-30), while designers' reports leave it. A project the owner has taken further (Theme
// Uploaded, Under Review, Live, Rejected, ...) is never touched, and nobody reporting yet changes nothing. Product Managers' reports
// say nothing about the stage.

/** The statuses reports can move a project out of; any other was set further on by hand. */
export const FOLLOWS_REPORTS: readonly ProjectStatus[] = ["planning", "under_designing", "design_completed", "under_development"];

const DESIGNER_RE = /designer|ui\/ux/i;
const DEVELOPER_RE = /developer/i;
const MANAGER_RE = /manager/i;

/** The status the project should move to given the designations of the people who reported on it, or null when it should stay as it is. */
export function detectBuildStatus(current: string | null, designations: (string | null | undefined)[]): ProjectStatus | null {
  if (!FOLLOWS_REPORTS.some((s) => s === current)) return null;
  const people = designations.filter((d) => !MANAGER_RE.test(d ?? ""));
  const next: ProjectStatus | null = people.some((d) => DEVELOPER_RE.test(d ?? ""))
    ? "under_development"
    : current !== "design_completed" && people.some((d) => DESIGNER_RE.test(d ?? ""))
      ? "under_designing"
      : null;
  return next && next !== current ? next : null;
}
