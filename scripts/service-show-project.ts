/**
 * Read-only: one Service project's record as the app sees it (status, contract present, profile, client, other projects of the client) and its
 * hour entries per day in a range, so "the hours are not in the week view" can be traced. Nothing is written.
 *
 *   npx tsx --env-file=.env.production.local scripts/service-show-project.ts "Pramesh Baskota" --from 2026-12-14 --to 2026-12-20
 */
import { connectToDatabase } from "../lib/db/connect";
import { ServiceChatSender } from "../models/service-chat";
import { ServiceProject } from "../models/service-project";
import { ServiceTimeEntry } from "../models/service-time-entry";
import { ServiceUpworkProfile } from "../models/service-upwork";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const name = process.argv[2];
  const from = arg("from");
  const to = arg("to");
  if (!name || name.startsWith("--") || !from || !to) throw new Error('Usage: service-show-project.ts "<name part>" --from YYYY-MM-DD --to YYYY-MM-DD');
  const mongoose = await connectToDatabase();
  console.log(`Read-only against ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const projects = await ServiceProject.find({ name: { $regex: escaped, $options: "i" } })
    .select("name clientId status upworkProfileId contract chatKeywords history")
    .lean<
      Array<{
        _id: string;
        name: string;
        clientId: string | null;
        status: string;
        upworkProfileId: string | null;
        contract: { status?: string; type?: string; startDate?: Date | null; endDate?: Date | null } | null;
        chatKeywords: string[];
        history: Array<{ toStatus: string; at: Date; reason?: string | null }>;
      }>
    >();
  const profiles = new Map((await ServiceUpworkProfile.find().select("name").lean<Array<{ _id: string; name: string }>>()).map((p) => [p._id, p.name]));
  const names = new Map(
    (await ServiceChatSender.find().select("externalId displayName").lean<Array<{ externalId: string; displayName: string }>>()).map((s) => [
      s.externalId,
      s.displayName,
    ])
  );
  for (const p of projects) {
    const last = p.history.at(-1);
    console.log(
      `${p.name} [${p._id}] status=${p.status} profile=${(p.upworkProfileId && profiles.get(p.upworkProfileId)) || "none"} contract=${
        p.contract ? `yes(${p.contract.type ?? "?"}, ${p.contract.status ?? "?"}, end ${p.contract.endDate?.toISOString().slice(0, 10) ?? "none"})` : "NONE"
      } keywords=[${p.chatKeywords.join(", ")}] lastStatusChange=${last ? `${last.toStatus} ${last.at.toISOString().slice(0, 10)}` : "none"}`
    );
    const siblings = p.clientId
      ? await ServiceProject.find({ clientId: p.clientId, _id: { $ne: p._id } })
          .select("name status")
          .lean<Array<{ name: string; status: string }>>()
      : [];
    for (const s of siblings) console.log(`   same client: ${s.name} (${s.status})`);
    const rows = await ServiceTimeEntry.find({
      $or: [{ projectId: p._id }, { "allocations.projectId": p._id }, { projectId: null, clientId: p.clientId }],
      entryDate: { $gte: new Date(`${from}T00:00:00Z`), $lte: new Date(`${to}T00:00:00Z`) },
    })
      .select("entryDate minutes state projectId senderExternalId")
      .sort({ entryDate: 1 })
      .lean<Array<{ entryDate: Date; minutes: number; state: string; projectId: string | null; senderExternalId: string }>>();
    for (const r of rows)
      console.log(
        `   ${r.entryDate.toISOString().slice(0, 10)} ${String(r.minutes).padStart(4)} min ${r.state.padEnd(12)} ${names.get(r.senderExternalId) ?? r.senderExternalId} project=${r.projectId ? "set" : "by client"}`
      );
    if (!rows.length) console.log("   no entries in the range");
  }
  if (!projects.length) console.log(`No project name contains "${name}".`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
