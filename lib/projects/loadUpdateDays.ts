import { ChatReport } from "@/models/chat-report";
import { TeamMember } from "@/models/team-member";
import { TimeEntry } from "@/models/time-entry";
import { projectTotals } from "./totals";

type ProjectLike = { _id: unknown; themeId: unknown; type?: string | null };

/**
 * Days a designer and a developer worked on each Theme Update project (owner 2026-12-03: "add days worked by designer in the Design column
 * and by developer in Development"). A theme's update reports (kind "update") plus the hours entered by hand on the project's own log (the
 * entries made from Chat reports are the same hours as those reports and are not counted twice, as in the cost). A designer's hours are
 * design days, a developer's development days (8.5 h a day); Product Managers and other roles count for neither. Null = no hours.
 */
export async function loadUpdateDays(projects: ProjectLike[]): Promise<Map<string, { designDays: number | null; developmentDays: number | null }>> {
  const updates = projects.filter((p) => p.type === "theme_update");
  const out = new Map<string, { designDays: number | null; developmentDays: number | null }>();
  if (updates.length === 0) return out;
  const [reports, manual] = await Promise.all([
    ChatReport.find({ status: "ok", memberId: { $ne: null }, kind: "update", themeId: { $in: updates.map((p) => p.themeId) } })
      .select("themeId memberId minutes")
      .lean<{ themeId: unknown; memberId: unknown; minutes: number }[]>(),
    TimeEntry.find({ projectId: { $in: updates.map((p) => p._id) }, chatReportKey: { $not: { $type: "string" } } })
      .select("projectId memberId hours")
      .lean<{ projectId: unknown; memberId: unknown; hours: number }[]>(),
  ]);
  const ids = new Set([...reports.map((r) => String(r.memberId)), ...manual.map((e) => String(e.memberId))]);
  const members = await TeamMember.find({ _id: { $in: [...ids] } })
    .select("designation")
    .lean<{ _id: unknown; designation: string }[]>();
  const designation = new Map(members.map((m) => [String(m._id), m.designation ?? null]));
  for (const p of updates) {
    const rows = [
      ...reports
        .filter((r) => String(r.themeId) === String(p.themeId))
        .map((r) => ({ minutes: r.minutes, designation: designation.get(String(r.memberId)) ?? null })),
      ...manual
        .filter((e) => String(e.projectId) === String(p._id))
        .map((e) => ({ minutes: e.hours * 60, designation: designation.get(String(e.memberId)) ?? null })),
    ];
    const t = projectTotals({ designDays: null, developmentDays: null }, rows);
    out.set(String(p._id), { designDays: t.designDays, developmentDays: t.developmentDays });
  }
  return out;
}
