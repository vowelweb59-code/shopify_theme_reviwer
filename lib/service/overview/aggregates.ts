import { memo } from "@/lib/cache/memo";
import { dmMatch } from "@/lib/service/dm-members";
import { loadAllTimeEntries } from "@/lib/service/hours/all-time";
import { expandAllocations, loadAttribution, projectOf } from "@/lib/service/hours/attribution";

// The all-time figures the Service overview works out from every time entry (about 12,000): per project, total minutes (everyone's and the
// team's), the last / first report day, every report day, and the team members' hours. They do not depend on the period or the filters, so they
// are worked out ONCE per minute (and dropped with the other `service:` caches when hours change) instead of on every page load (owner,
// 2026-12-16: "half a second is also important"; measured, the page was CPU-bound in this loop). Callers must COPY a map before changing it.
export interface OverviewAggregates {
  minutesAll: Map<string, number>;
  minutesTeam: Map<string, number>;
  dmHours: Map<string, Map<string, number>>;
  lastAnyDay: Map<string, string>;
  firstAnyDay: Map<string, string>;
  daysAny: Map<string, string[]>;
  daysDm: Map<string, string[]>;
  lastDmDay: Map<string, string>;
}

async function compute(today: string, names: Map<string, string>): Promise<OverviewAggregates> {
  const [entries, att] = await Promise.all([loadAllTimeEntries(), loadAttribution()]);
  const out: OverviewAggregates = {
    minutesAll: new Map(),
    minutesTeam: new Map(),
    dmHours: new Map(),
    lastAnyDay: new Map(),
    firstAnyDay: new Map(),
    daysAny: new Map(),
    daysDm: new Map(),
    lastDmDay: new Map(),
  };
  // The team test is the same for every entry of a sender: do it once per sender.
  const isDm = new Map<string, boolean>();
  const dm = (sender: string) => {
    let v = isDm.get(sender);
    if (v === undefined) isDm.set(sender, (v = dmMatch(names.get(sender)) !== null));
    return v;
  };
  const push = (m: Map<string, string[]>, k: string, v: string) => {
    const list = m.get(k);
    if (list) list.push(v);
    else m.set(k, [v]);
  };
  for (const e of expandAllocations(entries)) {
    const pid = projectOf(e, att.owner);
    if (!pid) continue;
    const who = names.get(e.senderExternalId);
    const team = dm(e.senderExternalId);
    const day = e.entryDate.toISOString().slice(0, 10);
    // Dates after today are typing errors and do not count as a report.
    if (day <= today) {
      if (day > (out.lastAnyDay.get(pid) ?? "")) out.lastAnyDay.set(pid, day);
      if (day < (out.firstAnyDay.get(pid) ?? "9999")) out.firstAnyDay.set(pid, day);
      push(out.daysAny, pid, day);
      if (team) {
        push(out.daysDm, pid, day);
        if (day > (out.lastDmDay.get(pid) ?? "")) out.lastDmDay.set(pid, day);
      }
    }
    if (team && who) {
      const m = out.dmHours.get(pid) ?? new Map<string, number>();
      m.set(who, (m.get(who) ?? 0) + e.minutes);
      out.dmHours.set(pid, m);
    }
    out.minutesAll.set(pid, (out.minutesAll.get(pid) ?? 0) + e.minutes);
    if (team) out.minutesTeam.set(pid, (out.minutesTeam.get(pid) ?? 0) + e.minutes);
  }
  return out;
}

export const loadOverviewAggregates = (today: string, names: Map<string, string>): Promise<OverviewAggregates> =>
  memo(`service:overview-aggregates:${today}`, 60_000, () => compute(today, names));
