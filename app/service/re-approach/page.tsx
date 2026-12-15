import Link from "next/link";
import { connectToDatabase } from "@/lib/db/connect";
import { canonicalBa } from "@/lib/service/ba-members";
import { loadAllTimeEntries } from "@/lib/service/hours/all-time";
import { expandAllocations, loadAttribution, projectOf } from "@/lib/service/hours/attribution";
import { istDate } from "@/lib/service/import/text";
import { rankProspects, type ClosedProject } from "@/lib/service/reapproach/score";
import { fmtUsd } from "@/lib/service/ui/format";
import { ServiceClient } from "@/models/service-client";
import { ServiceProject } from "@/models/service-project";

export const dynamic = "force-dynamic";

// Approach again (owner, 2026-12-15): finished clients worth contacting for new work, ranked from review stars, what the work was worth and
// how long ago the last report was. Data only, no Chat reading: see lib/service/reapproach/score.ts. Clients with a project still running
// are left out; clients with a 1-2 star review are never listed.
type Row = {
  _id: string;
  name: string;
  clientId: string | null;
  status: string;
  reviewRating: number | null;
  people: Array<{ role: string; name: string }>;
  contract: { type: "HOURLY" | "FIXED"; hourlyRateCents: number | null; fixedPriceCents: number | null } | null;
};

const CLOSED = new Set(["COMPLETED"]);
const DEAD = new Set(["COMPLETED", "CANCELLED", "ARCHIVED"]);

export default async function ReApproachPage({ searchParams }: { searchParams: Promise<{ ba?: string }> }) {
  const sp = await searchParams;
  await connectToDatabase();
  const today = istDate(new Date());
  const [rows, clients, entries, att] = await Promise.all([
    ServiceProject.find().select("name clientId status reviewRating people contract").lean<Row[]>(),
    ServiceClient.find().select("name inHouse").lean<Array<{ _id: string; name: string; inHouse?: boolean }>>(),
    loadAllTimeEntries(),
    loadAttribution(),
  ]);
  const minutes = new Map<string, number>();
  const last = new Map<string, string>();
  for (const e of expandAllocations(entries)) {
    const pid = projectOf(e, att.owner);
    if (!pid) continue;
    const day = e.entryDate.toISOString().slice(0, 10);
    minutes.set(pid, (minutes.get(pid) ?? 0) + e.minutes);
    if (day <= today && day > (last.get(pid) ?? "")) last.set(pid, day);
  }
  const clientName = new Map(clients.map((c) => [c._id, c.name]));
  const inHouse = new Set(clients.filter((c) => c.inHouse).map((c) => c._id));
  const baOf = (p: Row) => [...new Set(p.people.filter((x) => x.role === "BUSINESS_ANALYST").map((x) => canonicalBa(x.name)))].join(", ");

  const groups = new Map<string, { key: string; name: string; projects: ClosedProject[]; hasOpenProject: boolean; bas: Set<string> }>();
  for (const p of rows) {
    if (p.clientId && inHouse.has(p.clientId)) continue;
    const key = p.clientId ?? `p:${p._id}`;
    const g = groups.get(key) ?? {
      key,
      name: (p.clientId && clientName.get(p.clientId)) || p.name,
      projects: [],
      hasOpenProject: false,
      bas: new Set<string>(),
    };
    if (!DEAD.has(p.status)) g.hasOpenProject = true;
    if (CLOSED.has(p.status)) {
      const mins = minutes.get(p._id) ?? 0;
      const c = p.contract;
      const valueCents = !c
        ? null
        : c.type === "FIXED" && c.fixedPriceCents != null
          ? c.fixedPriceCents
          : c.hourlyRateCents != null
            ? Math.round((mins / 60) * c.hourlyRateCents)
            : null;
      g.projects.push({
        id: p._id,
        name: p.name,
        status: p.status,
        reviewRating: p.reviewRating,
        valueCents,
        minutes: mins,
        lastReport: last.get(p._id) ?? "",
      });
      for (const b of baOf(p).split(", ").filter(Boolean)) g.bas.add(b);
    }
    groups.set(key, g);
  }
  const ranked = rankProspects([...groups.values()], today);
  const basOf = new Map([...groups.values()].map((g) => [g.key, [...g.bas]]));
  const baOptions = [...new Set([...basOf.values()].flat())].sort();
  const ba = sp.ba && baOptions.includes(sp.ba) ? sp.ba : undefined;
  const shown = ranked.filter((r) => !ba || basOf.get(r.key)?.includes(ba)).slice(0, 150);
  const th = "px-4 py-2.5 font-medium";
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${on ? "border-primary bg-primary-tint font-medium text-primary-tint-text" : "border-border-subtle bg-surface text-zinc-600 hover:bg-surface-muted"}`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Approach again</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Finished clients worth contacting for new work, best first. Ranked from review stars, what the work was worth, repeat business and how recently we
          last reported. This is from the app&apos;s data only; check the project&apos;s Chat space before writing to a client. Clients with a project still
          running, and clients with a 1 or 2 star review, are left out.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-zinc-500">BA</span>
        <Link href="/service/re-approach" className={chip(!ba)}>
          All BAs
        </Link>
        {baOptions.map((n) => (
          <Link key={n} href={`/service/re-approach?ba=${encodeURIComponent(n)}`} className={chip(ba === n)}>
            {n}
          </Link>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className={th}>Client</th>
              <th className={th}>BA</th>
              <th className={th}>Review</th>
              <th className={`${th} text-right`}>Worth</th>
              <th className={`${th} text-right`}>Hours</th>
              <th className={th}>Last report</th>
              <th className={th}>Why</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {shown.map((r) => (
              <tr key={r.key}>
                <td className="px-4 py-2.5">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-zinc-500">{r.projects.length > 1 ? `${r.projects.length} projects` : r.projects[0]}</div>
                </td>
                <td className="px-4 py-2.5">{basOf.get(r.key)?.join(", ") || "—"}</td>
                <td className="px-4 py-2.5">{r.bestRating ? "★".repeat(r.bestRating) : "—"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.valueCents ? fmtUsd(r.valueCents) : "—"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{Math.round(r.hours)}</td>
                <td className="px-4 py-2.5">{r.lastReport || "—"}</td>
                <td className="px-4 py-2.5 text-xs text-zinc-500">{r.reasons.join(" · ")}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-zinc-500">
                  No clients to show.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
