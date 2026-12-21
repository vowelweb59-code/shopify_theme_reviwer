import { connectToDatabase } from "@/lib/db/connect";
import { persistPlan, runFollowUps } from "@/lib/service/import/persist";
import { filterPlanToDigitalMarketing } from "@/lib/service/import/dm-filter";
import { loadDmProjects } from "@/lib/service/import/dm-projects";
import { planImport, type SpaceInput } from "@/lib/service/import/plan";
import { loadClientRegistry } from "@/lib/service/import/rematch";
import { istMonthWindow } from "@/lib/service/chat/months";
import { ServiceChatMessage, ServiceChatSpace } from "@/models/service-chat";
import { ServiceTimeEntry } from "@/models/service-time-entry";

// Re-reads the TIMER STATUS messages already stored (no Google call) through the current parser and rules, month by month,
// the same way a Chat sync does, including its Digital Marketing filter (2026-11-21: without it the re-read would bring back the entries of
// people outside the team that the November clean-up removed). Use after a parser or rule change. Entries a person decided are kept. Prints totals before
// and after. A dry run unless --apply. Optional: --from=YYYY-MM to start at a month. The dry run compares the plan with the stored manual-report
// entries (would be removed / created / changed, with the hours); --client="Andrew Johnson" lists those lines for one client (2026-12-21).
//   npx tsx --env-file=.env.local scripts/service-reread-stored.ts [--apply] [--from=2026-01]
const apply = process.argv.includes("--apply");
const from = process.argv.find((a) => a.startsWith("--from="))?.slice(7) ?? "0000-00";
const clientFilter = process.argv
  .find((a) => a.startsWith("--client="))
  ?.slice(9)
  .toLowerCase();

async function totals() {
  const rows = await ServiceTimeEntry.aggregate<{ _id: string; n: number; minutes: number }>([
    { $group: { _id: "$state", n: { $sum: 1 }, minutes: { $sum: "$minutes" } } },
    { $sort: { _id: 1 } },
  ]);
  const placed = await ServiceTimeEntry.countDocuments({ projectId: { $ne: null } });
  return { byState: Object.fromEntries(rows.map((r) => [r._id, `${r.n} entries / ${(r.minutes / 60).toFixed(1)} h`])), placedOnProject: placed };
}

async function main() {
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  const space = await ServiceChatSpace.findOne({ type: "TIMER_STATUS" }).lean<{ _id: string; externalId: string; name: string } | null>();
  if (!space) throw new Error("No TIMER STATUS space stored yet.");
  const months = (
    await ServiceChatMessage.aggregate<{ _id: string }>([
      { $match: { spaceId: space._id } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$postedAt", timezone: "+05:30" } } } },
      { $sort: { _id: 1 } },
    ])
  )
    .map((m) => m._id)
    .filter((m) => m >= from);
  console.log("Before:", await totals());
  const clients = await loadClientRegistry();
  const dmProjects = await loadDmProjects();
  for (const month of months) {
    const { from: start, to } = istMonthWindow(month);
    const stored = await ServiceChatMessage.find({ spaceId: space._id, postedAt: { $gte: start, $lt: to } })
      .sort({ postedAt: 1 })
      .lean<Array<{ _id: string; externalId: string; senderExternalId: string; senderName: string; postedAt: Date; text: string }>>();
    const spaces: SpaceInput[] = [
      {
        externalId: space.externalId,
        name: space.name,
        type: "TIMER_STATUS",
        messages: stored.map((m) => ({
          externalId: m.externalId,
          senderExternalId: m.senderExternalId,
          senderName: m.senderName,
          postedAt: m.postedAt.toISOString(),
          text: m.text,
        })),
      },
    ];
    const plan = filterPlanToDigitalMarketing(planImport({ month, spaces, clients }), dmProjects);
    if (!apply) {
      console.log(`  ${month}: ${stored.length} messages -> ${plan.entries.length} planned entries`);
      const idOf = new Map(stored.map((m) => [m.externalId, m._id]));
      const who = new Map(stored.map((m) => [m.senderExternalId, m.senderName]));
      const cur = await ServiceTimeEntry.find({ source: "MANUAL_REPORT", sourceMessageId: { $in: stored.map((m) => m._id) } })
        .select("sourceMessageId source ordinal entryDate minutes state clientRaw senderExternalId")
        .lean<
          Array<{
            sourceMessageId: string;
            source: string;
            ordinal: number;
            entryDate: Date;
            minutes: number;
            state: string;
            clientRaw: string | null;
            senderExternalId: string;
          }>
        >();
      const k = (m: string, src: string, o: number) => `${m}|${src}|${o}`;
      const curBy = new Map(cur.map((r) => [k(r.sourceMessageId, r.source, r.ordinal), r]));
      const planBy = new Map(
        plan.entries.filter((e) => e.source === "MANUAL_REPORT").map((e) => [k(idOf.get(e.messageExternalId) ?? "", e.source, e.ordinal), e])
      );
      let removed = 0,
        removedMin = 0,
        created = 0,
        createdMin = 0,
        changed = 0,
        deltaMin = 0;
      const lines: string[] = [];
      const show = (raw: string | null | undefined) => !clientFilter || (raw ?? "").toLowerCase().includes(clientFilter);
      for (const [key, r] of curBy) {
        const e = planBy.get(key);
        if (r.state === "APPROVED" || r.state === "REJECTED") continue; // a person's decision is kept
        if (!e) {
          removed++;
          removedMin += r.minutes;
          if (show(r.clientRaw))
            lines.push(
              `    REMOVE  ${r.entryDate.toISOString().slice(0, 10)} ${String(r.minutes).padStart(4)} min ${who.get(r.senderExternalId) ?? r.senderExternalId} <- ${r.clientRaw}`
            );
        } else if (e.entryDate !== r.entryDate.toISOString().slice(0, 10) || e.minutes !== r.minutes) {
          changed++;
          deltaMin += e.minutes - r.minutes;
          if (show(r.clientRaw))
            lines.push(
              `    CHANGE  ${r.entryDate.toISOString().slice(0, 10)} ${r.minutes} min -> ${e.entryDate} ${e.minutes} min ${who.get(r.senderExternalId) ?? r.senderExternalId} <- ${r.clientRaw}`
            );
        }
      }
      for (const [key, e] of planBy)
        if (!curBy.has(key)) {
          created++;
          createdMin += e.minutes;
          if (show(e.clientRaw)) lines.push(`    CREATE  ${e.entryDate} ${String(e.minutes).padStart(4)} min ${e.senderName} <- ${e.clientRaw}`);
        }
      console.log(
        `    would remove ${removed} (${(removedMin / 60).toFixed(1)} h), create ${created} (${(createdMin / 60).toFixed(1)} h), change ${changed} (${(deltaMin / 60).toFixed(1)} h net)`
      );
      for (const l of lines.slice(0, 80)) console.log(l);
      if (lines.length > 80) console.log(`    ... ${lines.length - 80} more lines`);
      continue;
    }
    const r = await persistPlan(plan, spaces, { followUps: false });
    console.log(`  ${month}: ${stored.length} messages, created ${r.entriesCreated}, kept as reviewed ${r.entriesKeptAsReviewed}, removed ${r.entriesRemoved}`);
  }
  if (apply) {
    await runFollowUps();
    console.log("After:", await totals());
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
