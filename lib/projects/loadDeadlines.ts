import { connectToDatabase } from "@/lib/db/connect";
import { dayKey, todayInIst } from "@/lib/chat/teamActivity";
import { deadlineInfo, FINISHED_STATUSES } from "@/lib/projects/deadlines";
import { addWorkingDays, averageDays, BENCHMARK_TYPES, daysFromHours, extraDays, type Benchmark, type BenchmarkType } from "@/lib/projects/benchmarks";
import { loadProjectTotals } from "@/lib/projects/loadTotals";
import type { ProjectStatus } from "@/lib/projects/constants";
import { ChatReport } from "@/models/chat-report";
import { Project } from "@/models/project";
import { TeamMember } from "@/models/team-member";
import { Theme } from "@/models/theme";
import { roleStarts } from "@/lib/projects/roleStarts";
import { isInShopifyTeam } from "@/lib/projects/teamStatus";

/**
 * (Shared by GET /api/deadlines and GET /api/projects/[id]/deadline.)
 * Every project that has a due date (all but Theme Update, which is continuous) with its deadline state.
 * A theme project's last report is the latest new-theme report on its theme; a preset project's, the latest
 * preset report linked to it (the same scoping as lib/projects/loadTotals.ts).
 *
 * Average-based deadlines (lib/projects/benchmarks.ts): for Theme and Preset Design & Development, the budget is the average working
 * days of the finished projects of that type; a project with no deadline set by hand is due its first report + the budget in working
 * days, and `extraDays` is what it has used beyond the budget.
 */
export async function loadDeadlines() {
  await connectToDatabase();
  const [projects, themes, latest, reporterRows] = await Promise.all([
    Project.find({ type: { $ne: "theme_update" } })
      .select("themeId name portal type status deadline designDeadline developmentDeadline designDays developmentDays members.memberId")
      .lean(),
    Theme.find().select("name").lean(),
    ChatReport.aggregate<{ _id: { kind: string; key: unknown }; date: Date; first: Date }>([
      { $match: { status: "ok", kind: { $in: ["theme", "preset"] } } },
      {
        $group: {
          _id: { kind: "$kind", key: { $cond: [{ $eq: ["$kind", "theme"] }, "$themeId", "$projectId"] } },
          date: { $max: "$date" },
          first: { $min: "$date" },
        },
      },
    ]),
    // Each person's first report per theme (theme work) or preset project (preset work): feeds the design / development start dates and names.
    ChatReport.aggregate<{ _id: { kind: string; key: unknown; memberId: unknown }; first: Date }>([
      { $match: { status: "ok", kind: { $in: ["theme", "preset"] }, memberId: { $ne: null } } },
      {
        $group: {
          _id: { kind: "$kind", key: { $cond: [{ $eq: ["$kind", "theme"] }, "$themeId", "$projectId"] }, memberId: "$memberId" },
          first: { $min: "$date" },
        },
      },
    ]),
  ]);
  const memberIds = new Set<string>();
  for (const r of reporterRows) memberIds.add(String(r._id.memberId));
  for (const p of projects) for (const m of (p.members ?? []) as { memberId: unknown }[]) memberIds.add(String(m.memberId));
  const teamRows = await TeamMember.find({ _id: { $in: [...memberIds] } })
    .select("name designation inactive department leftOn")
    .lean<{ _id: unknown; name: string; designation?: string | null; inactive?: boolean; department?: string; leftOn?: Date | null }[]>();
  const people = new Map(teamRows.map((t) => [String(t._id), { name: t.name, designation: t.designation ?? null }]));
  const currentIds = new Set(teamRows.filter((t) => isInShopifyTeam(t, todayInIst())).map((t) => String(t._id)));
  const reportersOf = new Map<string, { name: string; designation: string | null; firstOn: string }[]>();
  for (const r of reporterRows) {
    const person = people.get(String(r._id.memberId));
    if (!r._id.key || !person) continue;
    const k = `${r._id.kind}:${String(r._id.key)}`;
    const list = reportersOf.get(k) ?? [];
    list.push({ ...person, firstOn: dayKey(r.first) });
    reportersOf.set(k, list);
  }
  const themeName = new Map(themes.map((t) => [String(t._id), t.name as string]));
  const lastReport = new Map(latest.filter((l) => l._id.key).map((l) => [`${l._id.kind}:${String(l._id.key)}`, dayKey(l.date)]));
  const firstReport = new Map(latest.filter((l) => l._id.key).map((l) => [`${l._id.kind}:${String(l._id.key)}`, dayKey(l.first)]));
  const today = todayInIst();

  // The benchmark per type, from the finished projects' total days (hours of everyone but managers / 8.5).
  const totals = await loadProjectTotals(projects);
  const usedDaysOf = (id: unknown) => daysFromHours(totals.get(String(id))?.totalHours ?? 0);
  const benchmarks = {} as Record<BenchmarkType, Benchmark | null>;
  for (const type of BENCHMARK_TYPES) {
    benchmarks[type] = averageDays(
      projects.filter((p) => (p.type ?? "theme_development") === type && FINISHED_STATUSES.includes(p.status)).map((p) => usedDaysOf(p._id))
    );
  }

  // The same for each stage (owner 2026-12-03): the average design days and development days of the finished projects of the type,
  // so a stage with no deadline set by hand is due its first designer / developer report + that average in working days.
  const stageBenchmarks = {} as Record<BenchmarkType, { design: Benchmark | null; development: Benchmark | null }>;
  for (const type of BENCHMARK_TYPES) {
    const finished = projects.filter((p) => (p.type ?? "theme_development") === type && FINISHED_STATUSES.includes(p.status));
    stageBenchmarks[type] = {
      design: averageDays(finished.map((p) => totals.get(String(p._id))?.designDays ?? 0)),
      development: averageDays(finished.map((p) => totals.get(String(p._id))?.developmentDays ?? 0)),
    };
  }

  const rows = projects.map((p) => {
    const type = p.type ?? "theme_development";
    const lastReportOn = (type === "preset_development" ? lastReport.get(`preset:${String(p._id)}`) : lastReport.get(`theme:${String(p.themeId)}`)) ?? null;
    const status = (p.status ?? null) as ProjectStatus | null;
    const startedOn = (type === "preset_development" ? firstReport.get(`preset:${String(p._id)}`) : firstReport.get(`theme:${String(p.themeId)}`)) ?? null;
    const benchmark = type === "theme_development" || type === "preset_development" ? benchmarks[type as BenchmarkType] : null;
    const usedDays = usedDaysOf(p._id);
    // A rejected project is closed: no average-based date, no budget to measure against.
    const rejected = status === "rejected";
    const averageDeadline = !rejected && benchmark && startedOn ? addWorkingDays(startedOn, benchmark.days) : null;
    const handDeadline = p.deadline ? dayKey(p.deadline) : null;
    const effectiveDeadline = handDeadline ?? averageDeadline;
    const roles = roleStarts(
      reportersOf.get(type === "preset_development" ? `preset:${String(p._id)}` : `theme:${String(p.themeId)}`) ?? [],
      ((p.members ?? []) as { memberId: unknown }[])
        .filter((m) => currentIds.has(String(m.memberId)))
        .map((m) => people.get(String(m.memberId)))
        .filter((x): x is { name: string; designation: string | null } => !!x)
    );
    const stageBench = type === "theme_development" || type === "preset_development" ? stageBenchmarks[type as BenchmarkType] : null;
    const designAverageDeadline = !rejected && stageBench?.design && roles.designStart ? addWorkingDays(roles.designStart, stageBench.design.days) : null;
    const developmentAverageDeadline =
      !rejected && stageBench?.development && roles.developmentStart ? addWorkingDays(roles.developmentStart, stageBench.development.days) : null;
    return {
      designAverageDeadline,
      developmentAverageDeadline,
      designBudgetDays: rejected ? null : (stageBench?.design?.days ?? null),
      developmentBudgetDays: rejected ? null : (stageBench?.development?.days ?? null),
      designStart: roles.designStart,
      developmentStart: roles.developmentStart,
      designers: roles.designers,
      developers: roles.developers,
      designDeadline: p.designDeadline ? dayKey(p.designDeadline) : null,
      developmentDeadline: p.developmentDeadline ? dayKey(p.developmentDeadline) : null,
      _id: String(p._id),
      name: p.name as string,
      themeName: themeName.get(String(p.themeId)) ?? null,
      portal: p.portal ?? null,
      type,
      status,
      deadline: handDeadline,
      lastReportOn,
      startedOn,
      // Budget = the average days of finished projects of this type (null for a Theme Update, or when none has finished with hours).
      budgetDays: rejected ? null : (benchmark?.days ?? null),
      budgetSample: benchmark?.sample ?? null,
      usedDays,
      extraDays: rejected ? null : extraDays(usedDays, benchmark?.days ?? null),
      averageDeadline,
      deadlineBasis: handDeadline ? "set" : averageDeadline ? "average" : null,
      ...deadlineInfo({ status, deadline: effectiveDeadline, lastReportOn, today }),
    };
  });

  return { today, benchmarks, stageBenchmarks, projects: rows };
}
