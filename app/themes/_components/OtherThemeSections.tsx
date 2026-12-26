"use client";

import { useState } from "react";
import Link from "next/link";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { Tabs } from "@/app/_components/ui/Tabs";
import { formatDateOnly as formatDate } from "@/app/_components/formatDate";
import { AUTHOR_ORDER, authorForTheme } from "@/lib/themes/authors";
import { STAGE_LABELS, type DemoSighting, type Lifecycle, type Stage } from "@/lib/themes/lifecycle";
import type { ProjectStatus } from "@/lib/projects/constants";
import { ReadinessCheck, type CheckableTheme } from "./ReadinessCheck";
import { AuthorHeader, HealthCell, ResultsCell, healthPercent, type CheckTotals } from "./themeCells";

export type OtherThemeRow = CheckableTheme & {
  lifecycle: Lifecycle;
  stage: Stage | null;
  statusLabel: string;
  projectId: string | null;
  projectStatus: ProjectStatus | null;
  portal: string | null;
  demoStores: DemoSighting[];
  latestAudit: { _id: string; startedAt: string } | null;
  checkTotals: CheckTotals | null;
};

const STATUS_TONE: Record<string, string> = {
  "Under Review": "bg-status-info-bg text-status-info-text",
  "Error Given": "bg-status-warning-bg text-status-warning-text",
  Rejected: "bg-status-fail-bg text-status-fail-text",
};

const empty = <span className="text-zinc-400">—</span>;

const themeColumn: TableColumn<OtherThemeRow> = {
  key: "theme",
  header: "Theme",
  className: "w-[14%]",
  render: (r) => (
    <Link href={`/themes/${r.theme._id}`} className="font-semibold text-zinc-950 hover:text-primary hover:underline dark:text-zinc-50">
      {r.theme.name}
    </Link>
  ),
  sortValue: (r) => r.theme.name,
};

// What the owner can set by hand. Designing / development also follow the team's reports, and under review a demo store sighting.
const SETTABLE: readonly [ProjectStatus, string][] = [
  ["under_designing", STAGE_LABELS.designing],
  ["under_development", STAGE_LABELS.development],
  ["theme_uploaded", STAGE_LABELS.uploaded],
  ["rejected", "Rejected"],
];

/** The status as a dropdown that saves to the theme's build project; plain text when there is nothing to change. */
function StatusCell({ row, onChanged }: { row: OtherThemeRow; onChanged: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tone = STATUS_TONE[row.statusLabel] ?? "bg-primary-tint text-primary-tint-text";
  const pill = `whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`;

  // No build project to save on, or a theme the owner closed for good (rejected without its project saying so).
  if (!row.projectId || (row.lifecycle === "rejected" && row.projectStatus !== "rejected")) {
    return (
      <span className={pill} title={row.projectId ? undefined : "Add this theme's project in Product Team to set a status."}>
        {row.statusLabel}
      </span>
    );
  }

  async function save(status: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${row.projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Couldn't save the status (error ${res.status}).`);
      else onChanged();
    } catch {
      setError("Lost connection to the server. Try again.");
    }
    setSaving(false);
  }

  // What is shown may not be one of the choices (Under Review comes from the demo store): it is then listed, but can't be picked.
  const current = SETTABLE.find(([, label]) => label === row.statusLabel)?.[0] ?? "";
  return (
    <span className="flex flex-col gap-1">
      <select
        aria-label={`Status of ${row.theme.name}`}
        className="w-44 cursor-pointer rounded-md border border-border-strong px-2 py-1 text-xs font-medium disabled:opacity-60"
        value={current}
        disabled={saving}
        onChange={(e) => void save(e.target.value)}
      >
        {current === "" && (
          <option value="" disabled>
            {row.statusLabel}
          </option>
        )}
        {SETTABLE.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-status-fail-text">{error}</span>}
    </span>
  );
}

const statusColumn = (onChanged: () => void): TableColumn<OtherThemeRow> => ({
  key: "status",
  header: "Status",
  className: "w-52",
  // The tone and the choice follow the row, so a saved row gets a fresh cell.
  render: (r) => <StatusCell key={`${r.theme._id}:${r.statusLabel}`} row={r} onChanged={onChanged} />,
  sortValue: (r) => r.statusLabel,
});

const demoStoreColumn: TableColumn<OtherThemeRow> = {
  key: "demoStore",
  header: "Demo store",
  render: (r) =>
    r.demoStores.length === 0 ? (
      empty
    ) : (
      <span className="flex flex-col gap-1 text-xs">
        {r.demoStores.map((d) => (
          <span key={d.store} className="flex flex-col whitespace-nowrap">
            <a href={d.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
              {d.store.replace("theme-store-", "")} {"↗\uFE0E"}
            </a>
            <span className="text-zinc-500">{d.current ? "live there now" : d.lastSeenAt ? `last seen ${formatDate(d.lastSeenAt)}` : ""}</span>
          </span>
        ))}
      </span>
    ),
};

const resultColumns: TableColumn<OtherThemeRow>[] = [
  {
    key: "version",
    header: "Version",
    render: (r) => (r.latestVersion ? <span className="font-mono text-xs tabular-nums">{r.latestVersion.version}</span> : empty),
  },
  {
    key: "lastCheck",
    header: "Last check",
    render: (r) => (r.latestAudit ? <span className="whitespace-nowrap text-zinc-600 dark:text-zinc-400">{formatDate(r.latestAudit.startedAt)}</span> : empty),
    sortValue: (r) => (r.latestAudit ? new Date(r.latestAudit.startedAt).getTime() : -1),
  },
  { key: "health", header: "Health", render: (r) => <HealthCell totals={r.checkTotals} />, sortValue: (r) => healthPercent(r.checkTotals) ?? -1 },
  { key: "results", header: "Pass / Fail / Warn", className: "whitespace-nowrap", render: (r) => <ResultsCell totals={r.checkTotals} /> },
];

const openLink = (r: OtherThemeRow) => (
  <Link href={`/themes/${r.theme._id}`} className="whitespace-nowrap text-xs font-medium text-primary hover:underline" aria-label={`Open ${r.theme.name}`}>
    Open →
  </Link>
);

/** The same author-grouped accordion as the live themes table. */
function AuthorTable({ rows, columns, emptyMessage }: { rows: OtherThemeRow[]; columns: TableColumn<OtherThemeRow>[]; emptyMessage: string }) {
  return (
    <ResponsiveTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.theme._id}
      emptyMessage={emptyMessage}
      groupBy={{
        key: (r) => authorForTheme(r.theme.name, r.portal),
        order: AUTHOR_ORDER,
        header: (author, group) => <AuthorHeader author={author} count={group.length} />,
      }}
    />
  );
}

const STAGES = Object.keys(STAGE_LABELS) as Stage[];
type View = "all" | "other" | Stage;

/** Themes not on the Theme Store, filtered by the step each is at. */
export function NotLiveSection({ rows, onChanged }: { rows: OtherThemeRow[]; onChanged: () => void }) {
  const [view, setView] = useState<View>("all");
  // Panels opened so far stay mounted when closed, so a check that is running keeps its progress.
  const [opened, setOpened] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);

  const inView = (v: View) => rows.filter((r) => v === "all" || (r.stage ?? "other") === v);
  const shownRows = inView(view);
  const views: { id: View; label: string }[] = [
    { id: "all", label: "All" },
    ...STAGES.map((id) => ({ id, label: STAGE_LABELS[id] })),
    // Only when something is in none of the four (not started, on hold).
    ...(inView("other").length > 0 ? [{ id: "other" as const, label: "Not started" }] : []),
  ];

  const columns: TableColumn<OtherThemeRow>[] = [
    themeColumn,
    statusColumn(onChanged),
    ...(shownRows.some((r) => r.demoStores.length > 0) ? [demoStoreColumn] : []),
    ...resultColumns,
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (r) => (
        <span className="inline-flex items-center gap-3 whitespace-nowrap">
          <button
            type="button"
            aria-expanded={shown === r.theme._id}
            onClick={() => {
              setOpened((o) => (o.includes(r.theme._id) ? o : [...o, r.theme._id]));
              setShown((s) => (s === r.theme._id ? null : r.theme._id));
            }}
            className="text-xs font-medium text-primary hover:underline"
          >
            {shown === r.theme._id ? "Hide check" : "Check readiness"}
          </button>
          {openLink(r)}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">Not live yet</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Designing and development follow who is reporting. Set Uploaded or Rejected yourself. A theme turns Under Review when it shows on a Shopify demo store
          (checked hourly), and moves to the live table once it is on the Theme Store.
        </p>
      </div>
      <Tabs
        label="Status of themes not live yet"
        items={views.map((v) => ({ id: v.id, label: v.label, count: inView(v.id).length }))}
        activeId={view}
        onSelect={(id) => setView(id as View)}
      />
      <AuthorTable key={view} rows={shownRows} columns={columns} emptyMessage="No theme has this status." />
      {rows
        .filter((r) => opened.includes(r.theme._id))
        .map((r) => (
          <div key={r.theme._id} hidden={shown !== r.theme._id}>
            <ReadinessCheck row={r} onChanged={onChanged} onClose={() => setShown(null)} />
          </div>
        ))}
    </div>
  );
}

export function RejectedSection({ rows, onChanged }: { rows: OtherThemeRow[]; onChanged: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">Rejected themes</h2>
        <p className="mt-1 text-sm text-zinc-500">Themes you have marked Rejected, or closed. Pick another status to bring one back.</p>
      </div>
      <AuthorTable
        rows={rows}
        columns={[themeColumn, statusColumn(onChanged), ...resultColumns, { key: "actions", header: "", className: "text-right", render: openLink }]}
        emptyMessage="No theme is rejected."
      />
    </div>
  );
}
