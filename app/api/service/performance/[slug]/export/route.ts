import { connectToDatabase } from "@/lib/db/connect";
import { csvCell } from "@/lib/export/csvUtil";
import { loadPerformance } from "@/lib/service/performance/load";

export const dynamic = "force-dynamic";

const hours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;
const dollars = (cents: number) => Math.round(cents) / 100;

// CSV of one member's hours by client (owner 2026-12-02): every month side by side, or just ?month=YYYY-MM.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  const monthParam = url.searchParams.get("month");
  await connectToDatabase();
  const data = await loadPerformance(null);
  const m = data.members.find((x) => x.slug === slug);
  if (!m) return new Response("Member not found", { status: 404 });

  const name = (id: string) => data.projectInfo.get(id)?.name ?? "Unknown project";
  const status = (id: string) => data.projectInfo.get(id)?.status ?? "";
  const rows: (string | number)[][] = [];

  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const total = m.byMonth[monthParam]?.minutes ?? 0;
    rows.push(["Client project", "Status", "Hours", "Share of the month (%)", "Value earned (USD)"]);
    for (const p of m.projects) {
      const mins = p.byMonth[monthParam] ?? 0;
      if (!mins) continue;
      const value = p.minutes ? (p.valueCents * mins) / p.minutes : 0;
      rows.push([name(p.projectId), status(p.projectId), hours(mins), total ? Math.round((mins / total) * 100) : 0, dollars(value)]);
    }
    rows.push(["All clients", "", hours(total), 100, dollars(m.byMonth[monthParam]?.valueCents ?? 0)]);
  } else {
    const months = Object.keys(m.byMonth).sort();
    rows.push(["Client project", "Status", ...months.map((mo) => `${mo} (hours)`), "Total hours", "Value earned (USD)"]);
    for (const p of m.projects) {
      rows.push([name(p.projectId), status(p.projectId), ...months.map((mo) => hours(p.byMonth[mo] ?? 0)), hours(p.minutes), dollars(p.valueCents)]);
    }
    rows.push(["All clients", "", ...months.map((mo) => hours(m.byMonth[mo]?.minutes ?? 0)), hours(m.totalMinutes), dollars(m.valueCents)]);
  }

  const body = `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
  const file = `${slug}-hours${monthParam ? `-${monthParam}` : ""}.csv`.replace(/[^a-z0-9._-]/gi, "_");
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "no-store" },
  });
}
