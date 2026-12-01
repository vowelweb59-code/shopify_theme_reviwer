import "server-only";
import { connectToDatabase } from "@/lib/db/connect";
import { percentForStage, AUDIT_STAGES, type AuditStageKey } from "@/lib/audit/progress";
import { AuditRun } from "@/models/audit-run";
import { Theme } from "@/models/theme";
import { auditAllProgress, isAutoAuditRunning } from "./autoAudit";

export type ThemeAuditStatus = { percent: number; label: string };
export type GitAuditStatus = {
  running: boolean;
  /** "audit all" batch numbers; only the server process that started it knows them. */
  batch: { total: number; done: number; current: string | null } | null;
  /** By theme id: the audits in flight right now. A theme not listed is idle (or, in a batch, waiting its turn). */
  themes: Record<string, ThemeAuditStatus>;
};

/** An audit run that has not moved for this long is a dead one (the server restarted), not progress. */
const STALE_RUN_MS = 30 * 60 * 1000;

/**
 * What the Themes table shows while a Git audit runs: for each theme being audited, a percentage. The audit's own stage gives the
 * percentage (`percentForStage`); before its run exists the theme is still pulling its code from Git (the first few percent).
 */
export async function gitAuditStatus(): Promise<GitAuditStatus> {
  await connectToDatabase();
  const running = await isAutoAuditRunning();
  const progress = auditAllProgress();
  const batch = progress ? { total: progress.total, done: progress.done, current: progress.current } : null;
  const themes: Record<string, ThemeAuditStatus> = {};
  if (!running) return { running, batch, themes };

  const runs = await AuditRun.find({ status: "running", startedAt: { $gt: new Date(Date.now() - STALE_RUN_MS) } })
    .select("themeId currentStage stageProgress")
    .lean<{ themeId: unknown; currentStage?: string | null; stageProgress?: { completed: number; total: number } | null }[]>();
  for (const r of runs) {
    const stage = r.currentStage && r.currentStage in AUDIT_STAGES ? (r.currentStage as AuditStageKey) : null;
    themes[String(r.themeId)] = {
      percent: Math.max(5, percentForStage(stage, r.stageProgress)),
      label: stage ? AUDIT_STAGES[stage].label : "Starting the audit",
    };
  }
  // In a batch the current theme is pulling its code from Git until its audit run appears.
  if (batch?.current) {
    const t = await Theme.findOne({ name: batch.current }).select("_id").lean<{ _id: unknown }>();
    if (t && !themes[String(t._id)]) themes[String(t._id)] = { percent: 2, label: "Pulling the code from Git" };
  }
  return { running, batch, themes };
}
