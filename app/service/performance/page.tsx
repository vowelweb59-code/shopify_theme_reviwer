import Link from "next/link";
import { connectToDatabase } from "@/lib/db/connect";
import { loadPerformance } from "@/lib/service/performance/load";
import { fmtMinutes } from "@/lib/service/ui/format";
import { Meter, Stat, occupancyState, stars } from "./_components/PerfBits";

export const dynamic = "force-dynamic";

// Team performance > Overview (owner 2026-12-03): two tables for the ACTIVE members only (reported in the last 2 months, not left).
// 1. Availability: against the projects they work on now (Active / Partial hold), how much of the week is taken and how much is free.
// 2. Total worked hours and reviews: everything each member has reported, and their review score.
export default async function PerformanceOverview() {
  await connectToDatabase();
  const data = await loadPerformance(null);
  const { projectInfo } = data;
  const people = data.members.filter((m) => m.active).sort((a, b) => a.occupancy - b.occupancy || a.name.localeCompare(b.name));
  const team = {
    capacity: people.reduce((n, m) => n + m.capacityMinutes, 0),
    allocated: people.reduce((n, m) => n + m.allocatedMinutes, 0),
  };
  const th = "px-4 py-2.5 font-medium";
  const byHours = [...people].sort((a, b) => b.totalMinutes - a.totalMinutes || a.name.localeCompare(b.name));
  const link = (slug: string) => `/service/performance/${slug}`;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active members" value={people.length} note="reported in the last 2 months, still with the team" />
        <Stat label="Weekly availability" value={fmtMinutes(team.capacity)} note="8h 30m a day, Monday to Friday (part-timers less)" />
        <Stat
          label="On current projects"
          value={fmtMinutes(team.allocated)}
          note={team.capacity ? `${Math.round((team.allocated / team.capacity) * 100)}% of availability` : undefined}
        />
        <Stat
          label="Free to take on"
          value={fmtMinutes(Math.max(0, team.capacity - team.allocated))}
          note={team.allocated > team.capacity ? `Over-allocated by ${fmtMinutes(team.allocated - team.capacity)}` : "a week, across the team"}
        />
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Availability on current projects</h2>
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className={th}>Member</th>
                <th className={th}>Current projects (usual week)</th>
                <th className={th}>Taken of the weekly availability</th>
                <th className={`${th} text-right`}>Available</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {people.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                    No active members.
                  </td>
                </tr>
              )}
              {people.map((m) => {
                const st = occupancyState(m.occupancy);
                const running = m.projects.filter((p) => p.allocatedMinutes > 0).sort((a, b) => b.allocatedMinutes - a.allocatedMinutes);
                const nameOf = (id: string) => projectInfo.get(id)?.name ?? "Project";
                return (
                  <tr key={m.key} className="hover:bg-surface-muted/50">
                    <td className="px-4 py-2.5">
                      <Link href={link(m.slug)} className="font-medium text-zinc-900 hover:text-primary hover:underline dark:text-zinc-100">
                        {m.name}
                      </Link>
                      {m.designation && <div className="text-xs text-zinc-500">{m.designation}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {running.length === 0 ? (
                        <span className="text-zinc-500">No running project</span>
                      ) : (
                        <>
                          <div className="font-medium text-zinc-700 dark:text-zinc-300">
                            {running.length} project{running.length === 1 ? "" : "s"}
                          </div>
                          <div className="text-zinc-500" title={running.map((p) => `${nameOf(p.projectId)}: ${fmtMinutes(p.allocatedMinutes)}`).join("\n")}>
                            {running
                              .slice(0, 3)
                              .map((p) => `${nameOf(p.projectId)} ${fmtMinutes(p.allocatedMinutes)}`)
                              .join(" · ")}
                            {running.length > 3 ? ` · +${running.length - 3} more` : ""}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="w-72 px-4 py-2.5">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-medium">{fmtMinutes(m.allocatedMinutes)}</span>
                        <span className="text-zinc-500">
                          {Math.round(m.occupancy * 100)}% of {fmtMinutes(m.capacityMinutes)}
                        </span>
                      </div>
                      <div className="mt-1">
                        <Meter value={m.allocatedMinutes} max={m.capacityMinutes} over={m.occupancy > 1} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                      {m.occupancy > 1 ? (
                        <span className="text-status-fail-text">-{fmtMinutes(m.allocatedMinutes - m.capacityMinutes)}</span>
                      ) : (
                        fmtMinutes(m.capacityMinutes - m.allocatedMinutes)
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st.tone}`}>{st.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Total worked hours and reviews</h2>
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className={th}>Member</th>
                <th className={`${th} text-right`}>Total worked hours</th>
                <th className={`${th} text-right`}>Projects handled</th>
                <th className={`${th} text-right`}>Review</th>
                <th className={`${th} text-right`}>Projects reviewed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {byHours.map((m) => (
                <tr key={m.key} className="hover:bg-surface-muted/50">
                  <td className="px-4 py-2.5">
                    <Link href={link(m.slug)} className="font-medium text-zinc-900 hover:text-primary hover:underline dark:text-zinc-100">
                      {m.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtMinutes(m.totalMinutes)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{m.projectsHandled}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <span className={m.weightedRating !== null ? "text-status-warning-icon" : ""}>{stars(m.weightedRating)}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-zinc-500">
                    {m.ratedProjects} of {m.scoredProjects}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-zinc-500">
        Active = reported in the last 2 months and has not left. Availability is 8h 30m a day, Monday to Friday (half for Bhavesh, who works half days; Hamza by
        the day). A member&apos;s load is their usual week on the projects running now (Active or Partial hold): what they reported in the last 4 weeks, divided
        by 4. Available = the weekly availability minus that load. The review is each project&apos;s closing rating weighted by the member&apos;s hours on it (a
        project with no review counts as 3 stars; Cancelled and Not started projects do not count). Reported hours, not Upwork-verified.
      </p>
    </div>
  );
}
