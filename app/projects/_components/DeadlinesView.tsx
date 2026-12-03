"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { useApi } from "@/app/analytics/_components/useApi";
import { ProjectStatusPill } from "@/app/projects/_components/ProjectStatusPill";
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, PROJECT_TYPE_LABELS, type ProjectStatus, type ProjectType } from "@/lib/projects/constants";
import { stageTiming, type DeadlineInfo } from "@/lib/projects/deadlines";
import { day, StageLine, TimingLabel } from "@/app/projects/_components/deadlineFormat";

type Row = DeadlineInfo & {
  _id: string;
  name: string;
  themeName: string | null;
  portal: string | null;
  type: ProjectType;
  status: ProjectStatus | null;
  deadline: string | null;
  lastReportOn: string | null;
  startedOn: string | null;
  designStart: string | null;
  developmentStart: string | null;
  designers: string[];
  developers: string[];
  designDeadline: string | null;
  developmentDeadline: string | null;
  /** Average working days of the finished projects of this type, how many that is, the days this project has used, and the excess. */
  budgetDays: number | null;
  budgetSample: number | null;
  usedDays: number;
  extraDays: number | null;
  averageDeadline: string | null;
  deadlineBasis: "set" | "average" | null;
};
type Benchmark = { days: number; sample: number } | null;
type Data = { today: string; benchmarks: { theme_development: Benchmark; preset_development: Benchmark }; projects: Row[] };
type Filter = "all" | "open" | "finished" | "uploaded_completed" | "rejected";

// "Uploaded and Completed" (owner 2026-12-03): projects whose status is Theme Uploaded or Completed, by the status, not the deadline state.
const UPLOADED_OR_COMPLETED = ["theme_uploaded", "completed"];

const dash = <span className="text-zinc-400">—</span>;

const INPUT = "rounded-md border border-border-subtle bg-transparent px-2 py-1 text-sm";

/** The Deadlines view inside the Projects page (owner 2026-11-30: the Deadlines sidebar item moved into the Projects tab). */
export function DeadlinesView() {
  const { data, loading, error, reload } = useApi<Data>("/api/deadlines");
  const [filter, setFilter] = useState<Filter>("open");
  const [saveError, setSaveError] = useState<string | null>(null);

  async function saveDeadline(id: string, deadline: string) {
    return patchProject(id, { deadline }, "Couldn't save the deadline.");
  }

  async function saveStatus(id: string, status: ProjectStatus) {
    return patchProject(id, { status }, "Couldn't save the status.");
  }

  async function patchProject(id: string, body: Record<string, string>, fallback: string) {
    setSaveError(null);
    try {
      const res = await fetch(`/api/projects/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) setSaveError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? fallback);
    } catch {
      setSaveError("Lost connection to the server. Try again.");
    }
    reload();
  }

  const rows = useMemo(() => {
    const all = data?.projects ?? [];
    const shown = all.filter((r) =>
      filter === "all"
        ? true
        : filter === "open"
          ? r.state !== "finished" && r.state !== "rejected"
          : filter === "uploaded_completed"
            ? r.status !== null && UPLOADED_OR_COMPLETED.includes(r.status)
            : r.state === filter
    );
    // Open work by date (overdue first, no deadline last), then what's finished, latest first.
    const rank = (r: Row) => (r.state === "finished" || r.state === "rejected" ? 2 : r.date ? 0 : 1);
    return [...shown].sort(
      (a, b) => rank(a) - rank(b) || (rank(a) === 2 ? (b.date ?? "").localeCompare(a.date ?? "") : (a.date ?? "").localeCompare(b.date ?? ""))
    );
  }, [data, filter]);

  const overdue = data?.projects.filter((r) => r.state === "overdue").length ?? 0;
  const dueSoon = data?.projects.filter((r) => r.state === "due_soon").length ?? 0;

  const columns: TableColumn<Row>[] = [
    {
      key: "project",
      header: "Project",
      render: (r) => (
        <div>
          <Link href={`/projects/${r._id}`} className="font-medium text-zinc-950 hover:underline dark:text-zinc-50">
            {r.name}
          </Link>
          <div className="text-xs text-zinc-500">{[r.themeName, PROJECT_TYPE_LABELS[r.type], r.portal].filter(Boolean).join(" · ")}</div>
        </div>
      ),
      sortValue: (r) => r.name.toLowerCase(),
    },
    {
      key: "status",
      header: "Status",
      // Editable here (owner 2026-12-03); a Theme Update has no status. A rejection's stage / type / date are still set on the project's page.
      render: (r) =>
        r.status ? (
          <div className="flex flex-col items-start gap-1">
            <ProjectStatusPill status={r.status} />
            <select
              aria-label={`Status of ${r.name}`}
              className={INPUT}
              value={r.status}
              key={r.status}
              onChange={(e) => e.target.value !== r.status && saveStatus(r._id, e.target.value as ProjectStatus)}
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
        ) : (
          dash
        ),
      sortValue: (r) => r.status ?? "",
    },
    {
      key: "deadline",
      header: "Deadline",
      render: (r) =>
        r.state === "rejected" ? (
          dash
        ) : r.state === "finished" ? (
          <div>
            {r.date ? <span className="tabular-nums">{day(r.date)}</span> : <span className="text-zinc-400">No report yet</span>}
            <div className="text-xs text-zinc-500">
              {r.date ? "last report" : ""}
              {r.deadline || r.averageDeadline
                ? `${r.date ? " · " : ""}due ${day((r.deadline ?? r.averageDeadline) as string)}${r.deadline ? "" : " (average)"}`
                : ""}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <input
              type="date"
              aria-label={`Deadline for ${r.name}`}
              className={INPUT}
              defaultValue={r.deadline ?? ""}
              key={r.deadline ?? "none"}
              onBlur={(e) => e.target.value !== (r.deadline ?? "") && saveDeadline(r._id, e.target.value)}
            />
            {!r.deadline && r.averageDeadline && <span className="text-xs text-zinc-500">Average-based: {day(r.averageDeadline)}</span>}
          </div>
        ),
      sortValue: (r) => r.date ?? "~",
    },
    {
      key: "days",
      header: "Working days",
      render: (r) =>
        r.budgetDays === null ? (
          r.type === "theme_update" ? (
            dash
          ) : (
            <span className="tabular-nums text-zinc-600 dark:text-zinc-400">{r.usedDays} d used</span>
          )
        ) : (
          <div>
            <span className="tabular-nums">{r.usedDays}</span> <span className="text-zinc-500">of {r.budgetDays} d</span>
            {r.extraDays ? (
              <div className="text-xs font-medium text-status-fail-text">{r.extraDays} days extra</div>
            ) : r.usedDays > 0 ? (
              <div className="text-xs text-status-pass-text">within the average</div>
            ) : null}
          </div>
        ),
      sortValue: (r) => r.extraDays ?? -1,
    },
    // Stage columns (owner 2026-12-03): start = first report of a designer / developer, names = who reported or is assigned in that role,
    // stage deadlines are set by hand here.
    {
      key: "designStart",
      header: "Design start",
      render: (r) => (r.designStart ? <span className="tabular-nums">{day(r.designStart)}</span> : dash),
      sortValue: (r) => r.designStart ?? "~",
    },
    {
      key: "developmentStart",
      header: "Development start",
      render: (r) => (r.developmentStart ? <span className="tabular-nums">{day(r.developmentStart)}</span> : dash),
      sortValue: (r) => r.developmentStart ?? "~",
    },
    {
      key: "designers",
      header: "Designer",
      render: (r) => (r.designers.length ? r.designers.join(", ") : dash),
      sortValue: (r) => r.designers.join(", ").toLowerCase(),
    },
    {
      key: "developers",
      header: "Developer",
      render: (r) => (r.developers.length ? r.developers.join(", ") : dash),
      sortValue: (r) => r.developers.join(", ").toLowerCase(),
    },
    {
      key: "designDeadline",
      header: "Design deadline",
      render: (r) => (
        <input
          type="date"
          aria-label={`Design deadline for ${r.name}`}
          className={INPUT}
          defaultValue={r.designDeadline ?? ""}
          key={r.designDeadline ?? "none"}
          onBlur={(e) =>
            e.target.value !== (r.designDeadline ?? "") && patchProject(r._id, { designDeadline: e.target.value }, "Couldn't save the design deadline.")
          }
        />
      ),
      sortValue: (r) => r.designDeadline ?? "~",
    },
    {
      key: "developmentDeadline",
      header: "Development deadline",
      render: (r) => (
        <input
          type="date"
          aria-label={`Development deadline for ${r.name}`}
          className={INPUT}
          defaultValue={r.developmentDeadline ?? ""}
          key={r.developmentDeadline ?? "none"}
          onBlur={(e) =>
            e.target.value !== (r.developmentDeadline ?? "") &&
            patchProject(r._id, { developmentDeadline: e.target.value }, "Couldn't save the development deadline.")
          }
        />
      ),
      sortValue: (r) => r.developmentDeadline ?? "~",
    },
    {
      key: "state",
      header: "Timing",
      render: (r) => (
        <div>
          <TimingLabel r={r} />
          <StageLine
            label="Design"
            t={stageTiming({
              stage: "design",
              deadline: r.designDeadline,
              status: r.status,
              developmentStarted: !!r.developmentStart,
              today: data?.today ?? "",
            })}
          />
          <StageLine
            label="Development"
            t={stageTiming({
              stage: "development",
              deadline: r.developmentDeadline,
              status: r.status,
              developmentStarted: !!r.developmentStart,
              today: data?.today ?? "",
            })}
          />
        </div>
      ),
      sortValue: (r) => r.daysLeft ?? 99999,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">Deadlines</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">
            When each project is due. A project without a date set by hand is due its first report plus the average working days of the finished projects of its
            type (Sundays off); “days extra” is the time used beyond that average. Pick a date to set your own. Once a project is Live or Completed, its last
            report date is shown instead.
            {data ? ` ${overdue} overdue, ${dueSoon} due within a week.` : ""}
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Show
          <select className={INPUT} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="open">Open projects</option>
            <option value="finished">Finished projects</option>
            <option value="uploaded_completed">Uploaded and Completed</option>
            <option value="rejected">Rejected projects</option>
            <option value="all">All projects</option>
          </select>
        </label>
      </div>

      {data && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["theme_development", "preset_development"] as const).map((type) => {
            const b = data.benchmarks[type];
            return (
              <div key={type} className="rounded-lg border border-border-subtle p-3">
                <div className="text-xs text-zinc-500">{PROJECT_TYPE_LABELS[type]}: average working time</div>
                {b ? (
                  <div className="mt-1 text-sm">
                    <span className="text-xl font-semibold tabular-nums">{b.days} days</span>{" "}
                    <span className="text-zinc-500">
                      across {b.sample} finished project{b.sample === 1 ? "" : "s"}
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-sm text-zinc-500">No finished project has hours yet, so there is no average to measure against.</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(error || saveError) && <p className="text-sm text-status-fail-text">{saveError ?? error}</p>}
      {loading && !data ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : (
        <ResponsiveTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r._id}
          theadClassName="bg-primary-tint text-primary-tint-text"
          emptyMessage="No projects here."
        />
      )}
    </div>
  );
}
