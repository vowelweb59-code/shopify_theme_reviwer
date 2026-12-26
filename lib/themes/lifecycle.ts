// Where a theme stands for the Themes page: live, uploaded (handed to Shopify, not live yet), still being built, or rejected.
// Sightings win over the hand-set project status: the public Theme Store first, then Shopify's ops demo stores.
import { PROJECT_STATUS_LABELS, type ProjectStatus } from "@/lib/projects/constants";

export type Lifecycle = "live" | "uploaded" | "development" | "rejected";

/** One ops demo store the theme has been seen on. */
export type DemoSighting = { store: string; url: string; current: boolean; lastSeenAt: string | null };

export type LifecycleFacts = {
  /** Theme.themeStoreLive: null = not decided yet, shown with the live themes. */
  themeStoreLive: boolean | null | undefined;
  /** Its build project is Rejected, or the owner closed the theme. */
  rejected: boolean;
  projectStatus: ProjectStatus | null;
  onDemoStore: boolean;
};

/** The four steps of a theme that is not live yet (owner 2026-12-26). null = none of them (not started, on hold, ...). */
export type Stage = "designing" | "development" | "uploaded" | "review";

export const STAGE_LABELS: Record<Stage, string> = {
  designing: "Under Designing",
  development: "Under Development",
  uploaded: "Uploaded",
  review: "Under Review",
};

// Designing and development come from who reports (lib/projects/buildStatus.ts); uploaded is set by hand; under review is set by
// an ops demo store sighting. A finished design waiting for a developer is still with design.
const STAGE_OF: Partial<Record<ProjectStatus, Stage>> = {
  under_designing: "designing",
  design_completed: "designing",
  under_development: "development",
  theme_uploaded: "uploaded",
  under_review: "review",
  error_given: "review",
};

export function themeLifecycle(f: LifecycleFacts): { lifecycle: Lifecycle; stage: Stage | null; statusLabel: string } {
  if (f.themeStoreLive !== false) return { lifecycle: "live", stage: null, statusLabel: "Live" };
  if (f.rejected) return { lifecycle: "rejected", stage: null, statusLabel: "Rejected" };
  const status = f.projectStatus;
  const stage: Stage | null = f.onDemoStore ? "review" : ((status && STAGE_OF[status]) ?? null);
  // Shopify sent errors: still under review, but worth saying.
  const statusLabel =
    status === "error_given" ? PROJECT_STATUS_LABELS.error_given : stage ? STAGE_LABELS[stage] : status ? PROJECT_STATUS_LABELS[status] : "Not started";
  return { lifecycle: stage === "uploaded" || stage === "review" ? "uploaded" : "development", stage, statusLabel };
}
