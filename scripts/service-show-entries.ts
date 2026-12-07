/**
 * Read-only: what the app stored for one person's reports in a date range, to explain "this report was not fetched".
 * Prints the person's Chat messages posted in the range (stored or not), then every hour entry with its client, project, state and flags.
 *
 *   npx tsx --env-file=.env.production.local scripts/service-show-entries.ts "Rupali" --from 2026-11-30 --to 2026-12-06
 *
 * Nothing is written. A report with no stored message was never fetched (sync stopped or the person is not read); a stored message with no
 * entry was not understood; an entry with no client or project waits in Review (a client the app does not have yet).
 */
import { connectToDatabase } from "../lib/db/connect";
import { ServiceChatMessage, ServiceChatSender } from "../models/service-chat";
import { ServiceClient } from "../models/service-client";
import { ServiceProject } from "../models/service-project";
import { ServiceTimeEntry } from "../models/service-time-entry";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const who = process.argv[2];
  const from = arg("from");
  const to = arg("to");
  if (!who || who.startsWith("--") || !from || !to) throw new Error('Usage: service-show-entries.ts "<name part>" --from YYYY-MM-DD --to YYYY-MM-DD');
  const mongoose = await connectToDatabase();
  console.log(`Read-only against ${mongoose.connection.host} / ${mongoose.connection.name}\n`);

  const needle = who.toLowerCase();
  const senders = (await ServiceChatSender.find().lean<{ externalId: string; displayName?: string; name?: string }[]>()).filter((s) =>
    `${s.displayName ?? ""} ${s.name ?? ""}`.toLowerCase().includes(needle)
  );
  if (!senders.length) return console.log(`No Chat sender matches "${who}".`);
  const ids = senders.map((s) => s.externalId);
  console.log(`Sender(s): ${senders.map((s) => `${s.displayName ?? s.name} (${s.externalId})`).join(", ")}`);

  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T23:59:59Z`);
  const messages = await ServiceChatMessage.find({
    senderExternalId: { $in: ids },
    postedAt: { $gte: new Date(start.getTime() - 86_400_000), $lte: new Date(end.getTime() + 86_400_000) },
  })
    .sort({ postedAt: 1 })
    .lean<{ externalId: string; postedAt: Date; kind?: string; text: string }[]>();
  console.log(`\nStored Chat messages around the range: ${messages.length}`);
  for (const m of messages) console.log(`  ${m.postedAt.toISOString().slice(0, 16)}Z  ${m.kind ?? ""}  ${m.text.split("\n")[0].slice(0, 60)}`);

  const entries = await ServiceTimeEntry.find({ senderExternalId: { $in: ids }, entryDate: { $gte: start, $lte: end } })
    .sort({ entryDate: 1, ordinal: 1 })
    .lean<
      {
        entryDate: Date;
        clientRaw?: string;
        clientId?: string;
        projectId?: string;
        minutes: number;
        state: string;
        flags: string[];
        notes: string[];
        source: string;
      }[]
    >();
  const clients = new Map((await ServiceClient.find().select("name").lean<{ _id: unknown; name: string }[]>()).map((c) => [String(c._id), c.name]));
  const projects = new Map(
    (await ServiceProject.find().select("name status").lean<{ _id: unknown; name: string; status: string }[]>()).map((p) => [String(p._id), p])
  );
  console.log(`\nHour entries ${from} to ${to}: ${entries.length}`);
  let total = 0;
  for (const e of entries) {
    const counted = e.state === "PARSED" || e.state === "APPROVED";
    if (counted) total += e.minutes;
    const proj = e.projectId ? projects.get(e.projectId) : null;
    console.log(
      `  ${e.entryDate.toISOString().slice(0, 10)}  ${String(e.minutes).padStart(4)} min  ${e.state.padEnd(12)} client=${e.clientId ? (clients.get(e.clientId) ?? e.clientId) : "NONE"}  project=${
        proj ? `${proj.name} (${proj.status})` : e.clientId ? "(by client)" : "NONE"
      }  ${e.flags.join(",")} ${e.notes.join(",")}  <- ${e.clientRaw ?? ""}`
    );
  }
  console.log(`\nCounted (parsed or approved): ${Math.floor(total / 60)} h ${total % 60} min`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
