import "server-only";
import { analyseSpace, formatSpaceThreads, type SpaceInsights } from "../import/space-insights";
import { listServiceMessages } from "./google";
import { serviceRefreshToken } from "./sync";
import type { SpaceReview } from "../import/space-review";
import { connectToDatabase } from "@/lib/db/connect";
import { ServiceProjectSpace } from "@/models/service-project-space";
import { ServiceSpaceReview } from "@/models/service-space-review";

// Temporary "Space scan" tab (owner, 2026-11-26): reads one whole Chat space through the Service Chat connection (its account must be a
// member) and lists the pending tasks and the pitch opportunities it finds. Nothing is stored in the database: the last result is kept in
// memory only, so it is gone after a restart and the owner presses Scan again. Chat can only be read on the live server.
export const SPACE_SCAN_SPACE = process.env.SERVICE_SPACE_SCAN_SPACE?.trim() || "spaces/AAQAYekyB1Y";
const SINCE = new Date("2019-01-01T00:00:00Z");

export interface SpaceScanResult extends SpaceInsights {
  space: string;
  scannedAt: string;
}

const g = globalThis as unknown as { __spaceScan?: SpaceScanResult };

export function lastSpaceScan(): SpaceScanResult | null {
  return g.__spaceScan ?? null;
}

export async function scanSpace(now = new Date()): Promise<SpaceScanResult> {
  const msgs = await listServiceMessages(await serviceRefreshToken(), SPACE_SCAN_SPACE, { from: SINCE, to: new Date(now.getTime() + 60_000) });
  const result: SpaceScanResult = {
    ...analyseSpace(msgs.map((m) => ({ id: m.externalId, sender: m.senderName, postedAt: m.postedAt, text: m.text }))),
    space: SPACE_SCAN_SPACE,
    scannedAt: now.toISOString(),
  };
  g.__spaceScan = result;
  return result;
}

/** The space as threaded plain text (a download), so it can be read by a person or an AI assistant outside the app. Default: the Lulu space, whole history. */
export async function exportSpaceText(opts: { space?: string; days?: number | null } = {}, now = new Date()): Promise<string> {
  const from = opts.days ? new Date(now.getTime() - opts.days * 86_400_000) : SINCE;
  const msgs = await listServiceMessages(await serviceRefreshToken(), opts.space ?? SPACE_SCAN_SPACE, { from, to: new Date(now.getTime() + 60_000) });
  return formatSpaceThreads(msgs.map((m) => ({ id: m.externalId, sender: m.senderName, postedAt: m.postedAt, text: m.text, threadName: m.threadName })));
}

/** Only a space connected to a project can be exported by id (the export token must not open every space the account is in). */
export async function isLinkedSpace(space: string): Promise<boolean> {
  await connectToDatabase();
  return Boolean(await ServiceProjectSpace.exists({ _id: space }));
}

export interface StoredSpaceReview {
  projectId: string | null;
  review: SpaceReview;
}

/** Every reviewed list loaded with scripts/import-space-review.ts, with the project each one is connected to (null = none yet). */
export async function loadSpaceReviews(): Promise<StoredSpaceReview[]> {
  await connectToDatabase();
  const docs = await ServiceSpaceReview.find().lean();
  return docs.map((d) => ({
    projectId: d.projectId ?? null,
    review: {
      space: d._id,
      client: d.client ?? null,
      reviewedAt: new Date(d.reviewedAt).toISOString(),
      source: d.source ?? null,
      tasks: (d.tasks ?? []).map((t) => ({
        group: t.group,
        text: t.text,
        asked: t.asked ?? null,
        who: t.who ?? null,
        evidence: t.evidence ?? null,
        threads: t.threads ?? null,
        risk: t.risk === true,
      })),
      opportunities: (d.opportunities ?? []).map((o) => ({ priority: o.priority, title: o.title, evidence: o.evidence ?? null, pitch: o.pitch ?? null })),
      notes: d.notes ?? [],
      health: d.health
        ? { level: d.health.level, reasons: (d.health.reasons ?? []).map((r) => ({ text: r.text, tag: r.tag ?? null, threads: r.threads ?? null })) }
        : null,
    },
  }));
}

export interface ProjectSpaceLink {
  space: string;
  projectId: string;
  displayName: string | null;
}

/** Which space is connected to which project (scripts/set-space-project.ts, link-matched-spaces.ts). */
export async function loadProjectSpaces(): Promise<ProjectSpaceLink[]> {
  await connectToDatabase();
  return (await ServiceProjectSpace.find().lean()).map((d) => ({ space: d._id, projectId: d.projectId, displayName: d.displayName ?? null }));
}
