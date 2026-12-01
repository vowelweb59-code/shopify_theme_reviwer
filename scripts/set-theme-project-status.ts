/**
 * Sets the status of one theme-team project (Themes > Product Team) by its exact name, case-insensitive. First case: "Kombat" rejected
 * (owner, 2026-11-30). Only a project of the given type changes (default Theme Design & Development); the old status is saved in
 * admin_audit_log (projects.set_status). A Rejected project is closed: no deadline, never overdue.
 *
 *   npx tsx --env-file=.env.production.local scripts/set-theme-project-status.ts "Kombat" --to rejected           # dry run
 *   npx tsx --env-file=.env.production.local scripts/set-theme-project-status.ts "Kombat" --to rejected --apply   # writes
 * Options: --type <theme_development|preset_development|theme_update> (default theme_development), --rejected-on YYYY-MM-DD (the
 * "Rejected on" date of the current round; Kombat: 2026-11-13, owner), --rejection-type internal|shopify (Kombat: shopify, owner).
 */
import { connectToDatabase } from "../lib/db/connect";
import { PROJECT_STATUSES, REJECTION_TYPES } from "../lib/projects/constants";
import { AdminAudit } from "../models/admin-audit";
import { Project } from "../models/project";

const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const flag = (n: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const name = argv.find((a, i) => !a.startsWith("--") && (i === 0 || !argv[i - 1].startsWith("--")));
const to = flag("to");
const type = flag("type") ?? "theme_development";

async function main() {
  if (!name || !to) throw new Error('Usage: set-theme-project-status.ts "<Project name>" --to <status> [--type T] [--apply]');
  if (!(PROJECT_STATUSES as readonly string[]).includes(to)) throw new Error(`Unknown status "${to}". One of: ${PROJECT_STATUSES.join(", ")}`);
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const projects = await Project.find({ type, name: new RegExp(`^${escaped}$`, "i") })
    .select("name status portal")
    .lean<{ _id: unknown; name: string; status: string | null; portal: string | null }[]>();
  if (projects.length !== 1) {
    const like = await Project.find({ name: new RegExp(escaped, "i") })
      .select("name type status")
      .lean<{ name: string; type: string; status: string }[]>();
    throw new Error(
      `${projects.length} ${type} projects are named "${name}". Similar: ${like.map((p) => `${p.name} (${p.type}, ${p.status})`).join("; ") || "none"}`
    );
  }
  const p = projects[0];
  const rejectedOn = flag("rejected-on");
  if (rejectedOn && !/^\d{4}-\d{2}-\d{2}$/.test(rejectedOn)) throw new Error("--rejected-on must be YYYY-MM-DD");
  const set: Record<string, unknown> = {};
  if (p.status !== to) set.status = to;
  if (rejectedOn) set.rejectedOn = new Date(`${rejectedOn}T00:00:00Z`);
  const rejectionType = flag("rejection-type");
  if (rejectionType) {
    if (!(REJECTION_TYPES as readonly string[]).includes(rejectionType)) throw new Error(`--rejection-type must be one of: ${REJECTION_TYPES.join(", ")}`);
    set.rejectionType = rejectionType;
  }
  if (!Object.keys(set).length) return console.log(`"${p.name}" is already ${to}.`);
  console.log(
    `"${p.name}" (portal ${p.portal ?? "none"}): ${apply ? "setting" : "would set"} ${to} (was ${p.status ?? "none"})${rejectedOn ? `, rejected on ${rejectedOn}` : ""}.`
  );
  if (!apply) return console.log("\nDry run: nothing written. Pass --apply to do it.");
  await Project.updateOne({ _id: p._id }, { $set: set });
  await AdminAudit.create({
    action: "projects.set_status",
    detail: { project: p.name, projectId: String(p._id), was: p.status, now: to, rejectedOn: rejectedOn ?? null },
  });
  console.log("Done.");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
);
