import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { dayKey, reportMonths, todayInIst, workLabel } from "@/lib/chat/teamActivity";
import { ChatReport } from "@/models/chat-report";
import { TeamMember } from "@/models/team-member";

// One team member's daily reports in a month (?month=YYYY-MM, default the current month in IST), newest day first.
type Report = {
  date: Date;
  postedAt: Date | null;
  createdAt: Date;
  themeName: string;
  kind: "theme" | "preset" | "update" | null;
  preset: string | null;
  memo: string;
  minutes: number;
  status: "ok" | "needs_review" | "ignored";
  reason: string | null;
};

export async function GET(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params;
  if (!isValidObjectId(memberId)) return invalidIdResponse("memberId");
  const requested = new URL(request.url).searchParams.get("month");
  if (requested !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(requested)) return NextResponse.json({ error: "month must be YYYY-MM." }, { status: 400 });

  await connectToDatabase();
  const member = await TeamMember.findById(memberId).select("name designation").lean<{ name: string; designation: string } | null>();
  if (!member) return NextResponse.json({ error: "Team member not found." }, { status: 404 });

  const month = requested ?? todayInIst().slice(0, 7);
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const [reports, months] = await Promise.all([
    ChatReport.find({ memberId, date: { $gte: start, $lt: end } })
      .select("date postedAt createdAt themeName kind preset memo minutes status reason")
      .lean<Report[]>(),
    reportMonths(),
  ]);

  const at = (r: Report) => (r.postedAt ?? r.createdAt).getTime();
  reports.sort((a, b) => b.date.getTime() - a.date.getTime() || at(a) - at(b));
  const byDay = new Map<string, Report[]>();
  for (const r of reports) byDay.set(dayKey(r.date), [...(byDay.get(dayKey(r.date)) ?? []), r]);

  return NextResponse.json({
    member: { name: member.name, designation: member.designation || null },
    month,
    months: months.includes(month) ? months : [month, ...months].sort().reverse(),
    // "Ignored" reports are not theme work and count nowhere, so they are listed but not added into the day's total.
    days: [...byDay].map(([date, list]) => ({
      date,
      minutes: list.filter((r) => r.status !== "ignored").reduce((sum, r) => sum + r.minutes, 0),
      reports: list.map((r) => ({
        work: r.themeName ? workLabel(r) : "Not matched to a theme",
        kind: r.kind,
        memo: r.memo,
        minutes: r.minutes,
        postedAt: r.postedAt ? r.postedAt.toISOString() : null,
        status: r.status,
        reason: r.status === "ok" ? null : r.reason,
      })),
    })),
  });
}
