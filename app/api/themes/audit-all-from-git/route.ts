import { NextResponse } from "next/server";
import { auditAllProgress, startAuditAllNow } from "@/lib/themes/autoAudit";
import { gitAuditStatus } from "@/lib/themes/gitAuditStatus";

/**
 * Whether a Git audit is running, the progress of the "audit all" batch when this server process started it (`progress`, with the
 * names of themes that failed), and the live percentage of every theme being audited (`themes`, by id) for the Themes table.
 */
export async function GET() {
  const status = await gitAuditStatus();
  return NextResponse.json({ running: status.running, progress: auditAllProgress(), themes: status.themes });
}

/**
 * "Audit all themes with a Git repository now": starts every live theme that has a repository, one at a time, and answers as soon
 * as the batch has begun (it takes many minutes). 409 while another Git audit is running; 404 when no theme has a repository.
 */
export async function POST() {
  const result = await startAuditAllNow();
  if (result.started) return NextResponse.json({ ok: true, total: result.total }, { status: 202 });
  if (result.reason === "none") return NextResponse.json({ error: "No live theme has a Git repository saved." }, { status: 404 });
  return NextResponse.json({ error: "Another Git audit is running. Wait for it to finish, then try again." }, { status: 409 });
}
