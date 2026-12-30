/**
 * Splits a client that shows as ONE project into two, one per Upwork profile (first case, owner 2026-12-30: "Tyler Wisdom has 2 projects, one on
 * Hasan and one on Pranit, treat them separately"). A New Project Update post never gives a client a second open project, so it is done here:
 *   1. the project the client has gets the --existing profile and the name "<Client> – <Profile>";
 *   2. a second Active hourly (Timer) project "<Client> – <Profile>" is created on the --new profile, or reused if the client already has it;
 *   3. each stored entry goes to the project whose profile is written in its report. An entry naming neither keeps its project; one that was
 *      only placed through the client waits in Review unless its reporter is on one of the two only. Shared and rejected entries are not touched;
 *   4. each profile's name becomes that project's "Written in Chat as" word, so later reports are placed the same way;
 *   5. a reporter whose hours all moved leaves the first project's team (the follow-ups add them to the new one).
 * Safe to run again. A dry run unless --apply (the owner runs it; it writes to the live database):
 *
 *   npx tsx --env-file=.env.production.local scripts/service-split-client.ts "Tyler Wisdom" --existing Hasan --new Pranit [--apply]
 *
 * Options for the new project: --rate <USD>, --limit-hours <H>, --ba <name>, --bd <name>, --start YYYY-MM-DD (default: its first report).
 * --create-profile adds a profile the app does not have yet. --project "<name>" picks the existing project when the client has several open.
 */
import { randomUUID } from "node:crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { recordServiceAudit } from "@/lib/service/audit/record";
import { sideByWrittenProfile } from "@/lib/service/hours/split-by-profile";
import { runFollowUps } from "@/lib/service/import/persist";
import { rematchClients } from "@/lib/service/import/rematch";
import { normalizeName } from "@/lib/service/import/text";
import { matchSender } from "@/lib/service/projects/sender-name";
import { ServiceChatSender } from "@/models/service-chat";
import { ServiceClient } from "@/models/service-client";
import { ServiceProject } from "@/models/service-project";
import { ServiceTimeEntry } from "@/models/service-time-entry";
import { ServiceUpworkProfile } from "@/models/service-upwork";

const VALUE_FLAGS = ["--existing", "--new", "--project", "--rate", "--limit-hours", "--ba", "--bd", "--start"];
const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const flag = (n: string) => {
  const i = argv.indexOf(`--${n}`);
  if (i < 0) return undefined;
  const v = argv[i + 1];
  if (!v || v.startsWith("--")) throw new Error(`--${n} needs a value.`);
  return v;
};
const clientArg = argv.find((a, i) => !a.startsWith("--") && !VALUE_FLAGS.includes(argv[i - 1] ?? ""));
const CLOSED = ["COMPLETED", "CANCELLED", "ARCHIVED"];

type Named = { _id: string; name: string; aliases: string[] };
type Person = { role: string; name: string; senderId: string | null };
type Project = {
  _id: string;
  name: string;
  status: string;
  startDate: Date | null;
  upworkProfileId: string | null;
  people: Person[];
  history: Array<{ reason?: string | null }>;
  contract: { hourlyRateCents: number | null } | null;
};
type Entry = {
  _id: string;
  clientRaw: string | null;
  profile: string | null;
  minutes: number;
  entryDate: Date;
  senderExternalId: string;
  allocations: unknown[];
};

const day = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? "?";
const money = (p: Project) => (p.contract?.hourlyRateCents ? `$${(p.contract.hourlyRateCents / 100).toFixed(2)}/h` : "no rate");
const person = (p: Project, role: string) => p.people.find((x) => x.role === role)?.name ?? "none";
const positive = (n: string) => {
  const v = flag(n);
  if (v === undefined) return null;
  if (!(Number(v) > 0)) throw new Error(`--${n} must be a number above 0.`);
  return Number(v);
};

async function main() {
  const existingArg = flag("existing");
  const newArg = flag("new");
  if (!clientArg || !existingArg || !newArg)
    throw new Error('Usage: service-split-client.ts "<Client>" --existing <Upwork profile> --new <Upwork profile> [--rate USD] [--apply]');
  const rate = positive("rate");
  const limit = positive("limit-hours");
  const start = flag("start");
  if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error("--start must be YYYY-MM-DD.");
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);

  const called = (name: string) => (x: Named) => [x.name, ...x.aliases].some((n) => normalizeName(n) === normalizeName(name));
  const clients = (await ServiceClient.find().select("name aliases").lean<Named[]>()).filter(called(clientArg));
  if (clients.length !== 1) throw new Error(`${clients.length} clients are called "${clientArg}"; need exactly one.`);
  const client = clients[0]!;

  const profiles = await ServiceUpworkProfile.find().select("name aliases").lean<Named[]>();
  const profileFor = (name: string): Named & { missing: boolean } => {
    const hit = profiles.filter(called(name));
    if (hit.length > 1) throw new Error(`${hit.length} Upwork profiles are called "${name}".`);
    if (hit.length) return { ...hit[0]!, missing: false };
    if (!argv.includes("--create-profile"))
      throw new Error(
        `The app has no Upwork profile called "${name}". Add --create-profile to create it, or use one of: ${profiles.map((p) => p.name).join(", ")}`
      );
    return { _id: randomUUID(), name, aliases: [], missing: true };
  };
  const oldProfile = profileFor(existingArg);
  const newProfile = profileFor(newArg);
  if (oldProfile._id === newProfile._id) throw new Error("--existing and --new are the same profile.");

  // The project to split (`old`) and, on a second run, the one already made for the new profile (`made`).
  const open = await ServiceProject.find({ clientId: client._id, status: { $nin: CLOSED } })
    .select("name status startDate upworkProfileId people history contract")
    .lean<Project[]>();
  const onNew = open.filter((p) => p.upworkProfileId === newProfile._id);
  if (onNew.length > 1) throw new Error(`The client already has ${onNew.length} open projects on ${newProfile.name}.`);
  const made = onNew[0] ?? null;
  const wanted = flag("project");
  const rest = open.filter((p) => p !== made && (!wanted || p.name === wanted));
  if (!rest.length && made)
    throw new Error(`The client's one open project is already on ${newProfile.name}: swap the two profiles (--existing ${newArg} --new ${existingArg}).`);
  if (rest.length !== 1)
    throw new Error(`Need exactly one open project to split, found ${rest.length} (${rest.map((p) => `"${p.name}"`).join(", ") || "none"}). See --project.`);
  const old = rest[0]!;
  if (old.upworkProfileId && old.upworkProfileId !== oldProfile._id)
    throw new Error(`"${old.name}" is on the profile ${profiles.find((p) => p._id === old.upworkProfileId)?.name ?? "(unknown)"}, not ${oldProfile.name}.`);

  const senders = await ServiceChatSender.find().select("externalId displayName").lean<Array<{ _id: string; externalId: string; displayName: string }>>();
  const senderOf = new Map(senders.map((s) => [s.externalId, s]));
  const entries = await ServiceTimeEntry.find({
    clientId: client._id,
    state: { $ne: "REJECTED" },
    projectId: { $in: [null, old._id, ...(made ? [made._id] : [])] },
  })
    .select("clientRaw profile minutes entryDate senderExternalId allocations")
    .sort({ entryDate: 1 })
    .lean<Entry[]>();
  const sides = [oldProfile, newProfile].map((p) => ({ names: [p.name, ...p.aliases] }));
  const toOld: Entry[] = [];
  const toNew: Entry[] = [];
  const unclear: Entry[] = [];
  for (const e of entries) {
    if (e.allocations?.length) continue; // shared by a person or the split rule
    const side = sideByWrittenProfile(e, sides);
    (side === 0 ? toOld : side === 1 ? toNew : unclear).push(e);
  }

  // Someone who reported only on the new project's profile is not on the first project's team.
  const idOf = (e: Entry) => senderOf.get(e.senderExternalId)?._id;
  const staying = new Set([...toOld, ...unclear].map(idOf));
  const moving = new Set(toNew.map(idOf).filter((x) => x && !staying.has(x)));
  const known = senders.map((s) => ({ id: s._id, displayName: s.displayName }));
  const leaves = (p: Person) => p.role === "EXECUTIVE" && moving.has(p.senderId ?? matchSender(p.name, known) ?? undefined);

  const oldName = `${client.name} – ${oldProfile.name}`;
  const newName = made?.name ?? `${client.name} – ${newProfile.name}`;
  const fresh = (p: { missing: boolean }) => (p.missing ? " (this profile will be created)" : "");
  console.log(`Existing project: "${old.name}" (${old.status}, ${money(old)}, started ${day(old.startDate)})`);
  console.log(`  BD ${person(old, "BUSINESS_DEVELOPER")}, BA ${person(old, "BUSINESS_ANALYST")}. ${old.history[0]?.reason ?? "No creation note"}.`);
  console.log(`  -> "${oldName}" on ${oldProfile.name}${fresh(oldProfile)}. Rate, status, BD and BA stay.`);
  if (made) console.log(`Second project: "${newName}" exists (${made.status}, ${money(made)}) and is reused as it is.`);
  else
    console.log(
      `Second project: "${newName}" will be created on ${newProfile.name}${fresh(newProfile)}. Active, Hourly, Timer, ${
        rate ? `$${rate.toFixed(2)}/h` : "NO RATE: its hours show no money until you set one (or add --rate)"
      }.`
    );
  const list = (title: string, rows: Entry[]) => {
    console.log(`\n${title}: ${rows.length} entries, ${(rows.reduce((n, r) => n + r.minutes, 0) / 60).toFixed(1)} h`);
    for (const r of rows) {
      const who = senderOf.get(r.senderExternalId)?.displayName ?? r.senderExternalId;
      console.log(`  ${day(r.entryDate)} ${String(r.minutes).padStart(4)} min  ${who}  <- ${r.clientRaw ?? ""}${r.profile ? ` [profile: ${r.profile}]` : ""}`);
    }
  };
  list(oldName, toOld);
  list(newName, toNew);
  list("Neither or both profiles written (not moved)", unclear);
  const gone = old.people.filter(leaves).map((p) => p.name);
  if (gone.length) console.log(`\nLeaves the team of "${oldName}": ${gone.join(", ")}`);
  if (!apply) return console.log("\nNothing written. Add --apply to do it.");

  for (const p of [oldProfile, newProfile]) if (p.missing) await ServiceUpworkProfile.create({ _id: p._id, name: p.name });
  const newId = made?._id ?? randomUUID();
  if (made) await ServiceProject.updateOne({ _id: newId }, { $addToSet: { chatKeywords: newProfile.name } });
  else {
    const from = start ? new Date(`${start}T00:00:00Z`) : (toNew[0]?.entryDate ?? new Date());
    const ba = flag("ba");
    const bd = flag("bd");
    await ServiceProject.create({
      _id: newId,
      name: newName,
      clientId: client._id,
      status: "ACTIVE",
      startDate: from,
      upworkProfileId: newProfile._id,
      chatKeywords: [newProfile.name],
      people: [...(ba ? [{ role: "BUSINESS_ANALYST", name: ba }] : []), ...(bd ? [{ role: "BUSINESS_DEVELOPER", name: bd }] : [])],
      history: [{ fromStatus: null, toStatus: "ACTIVE", reason: `Split from "${old.name}": the client's project on ${newProfile.name}`, at: new Date() }],
      contract: {
        type: "HOURLY",
        trackingMode: "TIMER",
        startDate: from,
        hourlyRateCents: rate ? Math.round(rate * 100) : null,
        weeklyLimitMinutes: limit ? Math.round(limit * 60) : null,
      },
    });
  }
  await ServiceProject.updateOne(
    { _id: old._id },
    {
      $set: { name: oldName, upworkProfileId: oldProfile._id, people: old.people.filter((p) => !leaves(p)) },
      $addToSet: { chatKeywords: oldProfile.name },
    }
  );
  await ServiceTimeEntry.updateMany({ _id: { $in: toOld.map((e) => e._id) } }, { $set: { projectId: old._id } });
  await ServiceTimeEntry.updateMany({ _id: { $in: toNew.map((e) => e._id) } }, { $set: { projectId: newId } });
  await recordServiceAudit("project.split_by_profile", { from: old._id, to: newId, moved: toNew.length, via: "scripts/service-split-client.ts" });
  await rematchClients();
  await runFollowUps();
  const waiting = await ServiceTimeEntry.countDocuments({
    clientId: client._id,
    projectId: null,
    state: { $ne: "REJECTED" },
    "allocations.0": { $exists: false },
  });
  console.log(`\nDone. Entries of ${client.name} still on no project (place them in Review): ${waiting}.`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
