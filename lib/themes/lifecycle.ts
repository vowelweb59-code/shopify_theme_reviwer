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

const HANDED_OVER: readonly ProjectStatus[] = ["theme_uploaded", "under_review", "error_given", "live"];

export function themeLifecycle(f: LifecycleFacts): { lifecycle: Lifecycle; statusLabel: string } {
  if (f.themeStoreLive !== false) return { lifecycle: "live", statusLabel: "Live" };
  if (f.rejected) return { lifecycle: "rejected", statusLabel: "Rejected" };
  const status = f.projectStatus;
  if (status === "error_given") return { lifecycle: "uploaded", statusLabel: PROJECT_STATUS_LABELS.error_given };
  if (f.onDemoStore) return { lifecycle: "uploaded", statusLabel: PROJECT_STATUS_LABELS.under_review };
  if (status && HANDED_OVER.includes(status)) return { lifecycle: "uploaded", statusLabel: PROJECT_STATUS_LABELS[status] };
  return { lifecycle: "development", statusLabel: status ? PROJECT_STATUS_LABELS[status] : "Not started" };
}
