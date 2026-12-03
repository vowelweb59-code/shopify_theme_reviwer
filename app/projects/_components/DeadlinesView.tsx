"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { Tabs } from "@/app/_components/ui/Tabs";
import { useApi } from "@/app/analytics/_components/useApi";
import { STATUS_TONE } from "@/app/projects/_components/ProjectStatusPill";
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, PROJECT_TYPE_LABELS, type ProjectStatus, type ProjectType } from "@/lib/projects/constants";
import { stageTiming, type DeadlineInfo } from "@/lib/projects/deadlines";
import { StageLine, TimingLabel } from "@/app/projects/_components/deadlineFormat";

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
  designAverageDeadline: string | null;
  developmentAverageDeadline: string | null;
  designBudgetDays: number | null;
  developmentBudgetDays: number | null;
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
type TimingFilter = "all" | "overdue" | "due_soon" | "on_track" | "no_deadline" | "stage_overdue";
type Filter = "all" | "open" | "finished" | "uploaded_completed" | "rejected";

// "Uploaded and Completed" (owner 2026-12-03): projects whose status is Theme Uploaded or Completed, by the status, not the deadline state.
const UPLOADED_OR_COMPLETED = ["theme_uploaded", "completed"];

/** "2026-10-29" -> "29 Oct 26": short enough for a dense table. */
const shortDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

const dash = <span className="text-zinc-400">—</span>;

const INPUT_SM = "w-[8.25rem] rounded-md border border-border-subtle bg-transparent px-1.5 py-0.5 text-xs";
const INPUT = "rounded-md border border-border-subtle bg-transparent px-2 py-1 text-sm";

/** The Deadlines view inside the Projects page (owner 2026-11-30: the Deadlines sidebar item moved into the Projects tab). */
export function DeadlinesView() {
  const { data, loading, error, reload } = useApi<Data>("/api/deadlines");
  const [filter, setFilter] = useState<Filter>("open");
  const [timing, setTiming] = useState<TimingFilter>("all");
  const [view, setView] = useState<"design" | "development">("design");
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
    // Deadline timing filter (owner 2026-12-03): the project deadline state, or "stage_overdue" = a design / development deadline has passed.
    const stageOverdue = (r: Row) =>
      (["design", "development"] as const).some(
        (stage) =>
          stageTiming({
            stage,
            deadline: stage === "design" ? (r.designDeadline ?? r.designAverageDeadline) : (r.developmentDeadline ?? r.developmentAverageDeadline),
            status: r.status,
            developmentStarted: !!r.developmentStart,
            today: data?.today ?? "",
          }).state === "overdue"
      );
    // One status per table (owner 2026-12-03): Design = Under Designing only, Development = Under Development only.
    const stageStatus = view === "design" ? "under_designing" : "under_development";
    const shownStage = shown.filter((r) => r.status === stageStatus);
    const byTiming = timing === "all" ? shownStage : shownStage.filter((r) => (timing === "stage_overdue" ? stageOverdue(r) : r.state === timing));
    // Open work by date (overdue first, no deadline last), then what's finished, latest first.
    const rank = (r: Row) => (r.state === "finished" || r.state === "rejected" ? 2 : r.date ? 0 : 1);
    return [...byTiming].sort(
      (a, b) => rank(a) - rank(b) || (rank(a) === 2 ? (b.date ?? "").localeCompare(a.date ?? "") : (a.date ?? "").localeCompare(b.date ?? ""))
    );
  }, [data, filter, timing, view]);

  const overdue = data?.projects.filter((r) => r.state === "overdue").length ?? 0;
  const dueSoon = data?.projects.filter((r) => r.state === "due_soon").length ?? 0;

  const stageOf = (r: Row, stage: "design" | "development") =>
    stageTiming({
      stage,
      deadline: stage === "design" ? (r.designDeadline ?? r.designAverageDeadline) : (r.developmentDeadline ?? r.developmentAverageDeadline),
      status: r.status,
      developmentStarted: !!r.developmentStart,
      today: data?.today ?? "",
    });

  // Compact layout (owner 2026-12-03: all columns on one screen): the design and development facts sit together in one cell each.
  const allCols: TableColumn<Row>[] = [
    {
      key: "project",
      header: "Project",
      className: "min-w-[11rem]",
      render: (r) => (
        <div>
          <Link href={`/projects/${r._id}`} className="text-sm font-medium text-zinc-950 hover:underline dark:text-zinc-50">
            {r.name}
          </Link>
          <div className="text-zinc-500">{r.portal}</div>
        </div>
      ),
      sortValue: (r) => r.name.toLowerCase(),
    },
    {
      key: "status",
      header: "Status",
      // Editable here; a Theme Update has no status. A rejection stage, type and date are still set on the project page.
      render: (r) =>
        r.status ? (
          <select
            aria-label={`Status of ${r.name}`}
            className={`cursor-pointer rounded-full border-0 py-0.5 pl-2 pr-1 text-xs font-medium ${STATUS_TONE[r.status]}`}
            value={r.status}
            key={r.status}
            onChange={(e) => e.target.value !== r.status && saveStatus(r._id, e.target.value as ProjectStatus)}
          >
            {PROJECT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {PROJECT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        ) : (
          dash
        ),
      sortValue: (r) => r.status ?? "",
    },
    {
      key: "deadline",
      header: "Project deadline",
      className: "min-w-[9.5rem]",
      render: (r) =>
        r.state === "rejected" ? (
          dash
        ) : r.state === "finished" ? (
          <div>
            {r.date ? <span className="tabular-nums">{shortDay(r.date)}</span> : <span className="text-zinc-400">No report yet</span>}
            <div className="text-zinc-500">
              {r.date ? "last report" : ""}
              {r.deadline || r.averageDeadline
                ? `${r.date ? " · " : ""}due ${shortDay((r.deadline ?? r.averageDeadline) as string)}${r.deadline ? "" : " (avg)"}`
                : ""}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            <input
              type="date"
              aria-label={`Deadline for ${r.name}`}
              className={INPUT_SM}
              defaultValue={r.deadline ?? ""}
              key={r.deadline ?? "none"}
              onBlur={(e) => e.target.value !== (r.deadline ?? "") && saveDeadline(r._id, e.target.value)}
            />
            {!r.deadline && r.averageDeadline && <span className="text-zinc-500">Average: {shortDay(r.averageDeadline)}</span>}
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
            <span className="tabular-nums text-zinc-600 dark:text-zinc-400">{r.usedDays} d</span>
          )
        ) : (
          <div>
            <span className="tabular-nums">{r.usedDays}</span> <span className="text-zinc-500">/ {r.budgetDays} d</span>
            {r.extraDays ? (
              <div className="font-medium text-status-fail-text">+{r.extraDays} d extra</div>
            ) : r.usedDays > 0 ? (
              <div className="text-status-pass-text">within avg</div>
            ) : null}
          </div>
        ),
      sortValue: (r) => r.extraDays ?? -1,
    },
    { key: "state", header: "Timing", render: (r) => <TimingLabel r={r} />, sortValue: (r) => r.daysLeft ?? 99999 },
  ];

  const pick = (keys: string[]) => keys.map((k) => allCols.find((c) => c.key === k)).filter((c): c is TableColumn<Row> => !!c);

  // One table per stage (owner 2026-12-03: "different tables for Design and development"): who worked it, when it started, its hand-set
  // deadline and how that stands.
  const stageCols = (stage: "design" | "development"): TableColumn<Row>[] => {
    const design = stage === "design";
    const who = (r: Row) => (design ? r.designers : r.developers);
    const start = (r: Row) => (design ? r.designStart : r.developmentStart);
    const deadlineOf = (r: Row) => (design ? r.designDeadline : r.developmentDeadline);
    const averageOf = (r: Row) => (design ? r.designAverageDeadline : r.developmentAverageDeadline);
    const budgetOf = (r: Row) => (design ? r.designBudgetDays : r.developmentBudgetDays);
    return [
      {
        key: `${stage}-who`,
        header: design ? "Designer" : "Developer",
        className: "min-w-[10rem]",
        render: (r) => (who(r).length ? who(r).join(", ") : <span className="text-zinc-400">No one yet</span>),
        sortValue: (r) => who(r).join(", ").toLowerCase(),
      },
      {
        key: `${stage}-start`,
        header: design ? "Design start" : "Development start",
        render: (r) => (start(r) ? <span className="tabular-nums">{shortDay(start(r) as string)}</span> : <span className="text-zinc-400">Not started</span>),
        sortValue: (r) => start(r) ?? "~",
      },
      {
        key: `${stage}-deadline`,
        header: design ? "Design deadline" : "Development deadline",
        render: (r) => (
          <div className="flex flex-col gap-0.5">
            <input
              type="date"
              aria-label={`${design ? "Design" : "Development"} deadline for ${r.name}`}
              className={INPUT_SM}
              defaultValue={deadlineOf(r) ?? ""}
              key={deadlineOf(r) ?? "none"}
              onBlur={(e) =>
                e.target.value !== (deadlineOf(r) ?? "") &&
                patchProject(
                  r._id,
                  design ? { designDeadline: e.target.value } : { developmentDeadline: e.target.value },
                  design ? "Could not save the design deadline." : "Could not save the development deadline."
                )
              }
            />
            {!deadlineOf(r) && averageOf(r) && (
              <span
                className="text-zinc-500"
                title={`Average ${budgetOf(r)} working days of the finished projects, from the first ${design ? "designer" : "developer"} report`}
              >
                Average: {shortDay(averageOf(r) as string)}
              </span>
            )}
          </div>
        ),
        sortValue: (r) => deadlineOf(r) ?? averageOf(r) ?? "~",
      },
      {
        key: `${stage}-timing`,
        header: "Timing",
        render: (r) => {
          const t = stageOf(r, stage);
          return t.state === "none" ? <span className="text-zinc-400">No deadline set</span> : <StageLine label="" t={t} />;
        },
        sortValue: (r) => stageOf(r, stage).daysLeft ?? 99999,
      },
    ];
  };

  // The project deadline (editable, as before) sits between the stage's own deadline and the stage's timing.
  const stage = stageCols(view);
  const columns: TableColumn<Row>[] = [...pick(["project", "status"]), ...stage.slice(0, -1), ...pick(["deadline"]), ...stage.slice(-1)];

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
        <div className="flex flex-wrap items-end gap-3">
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
          <label className="flex flex-col gap-1 text-xs text-zinc-500">
            Deadline timing
            <select className={INPUT} value={timing} onChange={(e) => setTiming(e.target.value as TimingFilter)}>
              <option value="all">All timings</option>
              <option value="overdue">Overdue</option>
              <option value="due_soon">Due within a week</option>
              <option value="on_track">On track</option>
              <option value="no_deadline">No deadline set</option>
              <option value="stage_overdue">A stage is overdue</option>
            </select>
          </label>
        </div>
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

      <Tabs
        label="Deadline tables"
        activeId={view}
        onSelect={(id) => setView(id as "design" | "development")}
        items={[
          { id: "design", label: "Design", count: data?.projects.filter((r) => r.status === "under_designing").length },
          { id: "development", label: "Development", count: data?.projects.filter((r) => r.status === "under_development").length },
        ]}
      />

      {(error || saveError) && <p className="text-sm text-status-fail-text">{saveError ?? error}</p>}
      {loading && !data ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : (
        <ResponsiveTable
          compact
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
