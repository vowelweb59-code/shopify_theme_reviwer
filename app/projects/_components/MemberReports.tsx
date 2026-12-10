"use client";

import { useState } from "react";
import Link from "next/link";
import { useApi } from "@/app/analytics/_components/useApi";

type Kind = "theme" | "preset" | "update" | null;
type Report = {
  work: string;
  kind: Kind;
  memo: string;
  minutes: number;
  postedAt: string | null;
  status: "ok" | "needs_review" | "ignored";
  reason: string | null;
};
type Data = {
  member: { name: string; designation: string | null };
  month: string;
  months: string[];
  days: { date: string; minutes: number; reports: Report[] }[];
};

const KIND_LABEL = { theme: "New theme", preset: "Preset", update: "Update" } as const;
const hours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} h`;
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function MemberReports({ memberId }: { memberId: string }) {
  const [month, setMonth] = useState("");
  const { data, loading, error } = useApi<Data>(`/api/team-activity/member/${memberId}${month ? `?month=${month}` : ""}`);
  const total = data?.days.reduce((sum, d) => sum + d.minutes, 0) ?? 0;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <Link href="/projects?view=current-work" className="text-sm text-primary underline">
        ← Current Work
      </Link>

      {error && <p className="text-sm text-status-fail-text">{error}</p>}
      {loading && !data && <p className="text-sm text-zinc-500">Loading…</p>}

      {data && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">{data.member.name}</h1>
              {data.member.designation && <p className="text-sm text-zinc-500">{data.member.designation}</p>}
              <p className="mt-1 text-sm text-zinc-500">
                {data.days.length} {data.days.length === 1 ? "day" : "days"} reported in {monthLabel(data.month)} · {hours(total)} in total
              </p>
            </div>
            <label className="text-sm text-zinc-600 dark:text-zinc-400">
              Month{" "}
              <select
                value={data.month}
                onChange={(e) => setMonth(e.target.value)}
                className="ml-1 rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm text-zinc-950 dark:text-zinc-50"
              >
                {data.months.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {data.days.length === 0 ? (
            <p className="text-sm text-zinc-500">No reports in {monthLabel(data.month)}.</p>
          ) : (
            <ol className="space-y-4">
              {data.days.map((d) => (
                <li key={d.date} className="rounded-lg border border-border-subtle bg-surface">
                  <div className="flex items-center justify-between border-b border-border-subtle bg-primary-tint px-4 py-2 text-sm font-medium text-primary-tint-text">
                    <span>{dayLabel(d.date)}</span>
                    <span className="tabular-nums">{hours(d.minutes)}</span>
                  </div>
                  <ul className="divide-y divide-border-subtle">
                    {d.reports.map((r, i) => (
                      <li key={i} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-zinc-950 dark:text-zinc-50">
                            {r.work}
                            {r.kind && (
                              <span className="ml-1.5 rounded-full bg-primary-tint px-1.5 py-0.5 text-[10px] font-medium uppercase text-primary-tint-text">
                                {KIND_LABEL[r.kind]}
                              </span>
                            )}
                            {r.status !== "ok" && (
                              <span className="ml-1.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-700 dark:text-amber-400">
                                {r.status === "ignored" ? "Not theme work" : "Needs review"}
                              </span>
                            )}
                          </div>
                          {r.memo && <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">{r.memo}</p>}
                          {r.reason && <p className="mt-0.5 text-xs text-zinc-500">{r.reason}</p>}
                        </div>
                        <div className="text-right text-xs text-zinc-500">
                          <div className="tabular-nums text-sm text-zinc-950 dark:text-zinc-50">{hours(r.minutes)}</div>
                          {r.postedAt && <div>Posted {timeLabel(r.postedAt)}</div>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
