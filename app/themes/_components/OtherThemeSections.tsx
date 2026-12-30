"use client";

import { useState } from "react";
import Link from "next/link";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { Tabs } from "@/app/_components/ui/Tabs";
import { formatDateOnly as formatDate } from "@/app/_components/formatDate";
import { AUTHOR_ORDER, authorForTheme } from "@/lib/themes/authors";
import { STAGE_LABELS, type DemoSighting, type Lifecycle, type Stage } from "@/lib/themes/lifecycle";
import { ReadinessCheck, type CheckableTheme } from "./ReadinessCheck";
import { AuthorHeader, GRID, HealthCell, ResultsCell, healthPercent, type CheckTotals } from "./themeCells";

export type OtherThemeRow = CheckableTheme & {
  lifecycle: Lifecycle;
  stage: Stage | null;
  portal: string | null;
  demoStores: DemoSighting[];
  latestAudit: { _id: string; startedAt: string } | null;
  checkTotals: CheckTotals | null;
};

const empty = <span className="text-zinc-400">—</span>;

const themeColumn: TableColumn<OtherThemeRow> = {
  key: "theme",
  header: "Theme",
  width: GRID.theme,
  render: (r) => (
    <Link href={`/themes/${r.theme._id}`} className="font-semibold text-zinc-950 hover:text-primary hover:underline dark:text-zinc-50">
      {r.theme.name}
    </Link>
  ),
  sortValue: (r) => r.theme.name,
};

const demoStoreColumn: TableColumn<OtherThemeRow> = {
  key: "demoStore",
  header: "Demo store",
  width: GRID.demoStore,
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
    width: GRID.version,
    render: (r) => (r.latestVersion ? <span className="font-mono text-xs tabular-nums">{r.latestVersion.version}</span> : empty),
  },
  {
    key: "lastCheck",
    header: "Last check",
    width: GRID.lastCheck,
    render: (r) => (r.latestAudit ? <span className="whitespace-nowrap text-zinc-600 dark:text-zinc-400">{formatDate(r.latestAudit.startedAt)}</span> : empty),
    sortValue: (r) => (r.latestAudit ? new Date(r.latestAudit.startedAt).getTime() : -1),
  },
  {
    key: "health",
    header: "Health",
    width: GRID.health,
    render: (r) => <HealthCell totals={r.checkTotals} />,
    sortValue: (r) => healthPercent(r.checkTotals) ?? -1,
  },
  { key: "results", header: "Pass / Fail / Warn", width: GRID.results, className: "whitespace-nowrap", render: (r) => <ResultsCell totals={r.checkTotals} /> },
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
type View = "all" | "other" | "rejected" | Stage;

/** Themes not on the Theme Store, filtered by the step each is at. Rejected ones are in their own tab only, not under All. */
export function NotLiveSection({ rows, onChanged }: { rows: OtherThemeRow[]; onChanged: () => void }) {
  const [view, setView] = useState<View>("all");
  // Panels opened so far stay mounted when closed, so a check that is running keeps its progress.
  const [opened, setOpened] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);

  const inView = (v: View) => rows.filter((r) => (r.lifecycle === "rejected" ? v === "rejected" : v === "all" || (r.stage ?? "other") === v));
  const shownRows = inView(view);
  const views: { id: View; label: string }[] = [
    { id: "all", label: "All" },
    ...STAGES.map((id) => ({ id, label: STAGE_LABELS[id] })),
    // Only when something is in none of the four (not started, on hold).
    ...(inView("other").length > 0 ? [{ id: "other" as const, label: "Not started" }] : []),
    { id: "rejected", label: "Rejected" },
  ];

  const columns: TableColumn<OtherThemeRow>[] = [
    themeColumn,
    // For every filter or for none, so the columns stay in place when the filter changes.
    ...(rows.some((r) => r.demoStores.length > 0) ? [demoStoreColumn] : []),
    ...resultColumns,
    {
      key: "actions",
      header: "",
      width: GRID.actions,
      className: "text-right",
      render: (r) => (
        <span className="inline-flex flex-col items-end gap-1 whitespace-nowrap">
          {view !== "rejected" && (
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
          )}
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
          Designing and development follow who is reporting. Set Uploaded or Rejected on the theme&apos;s project in{" "}
          <Link href="/projects" className="font-medium text-primary hover:underline">
            Product Team
          </Link>
          ; another status there brings a rejected theme back. A theme turns Under Review when it shows on a Shopify demo store (checked hourly), and moves to
          the live table once it is on the Theme Store.
        </p>
      </div>
      <Tabs
        label="Status of themes not live yet"
        items={views.map((v) => ({ id: v.id, label: v.label, count: inView(v.id).length }))}
        activeId={view}
        onSelect={(id) => setView(id as View)}
      />
      <AuthorTable key={view} rows={shownRows} columns={columns} emptyMessage={view === "rejected" ? "No theme is rejected." : "No theme has this status."} />
      {rows
        .filter((r) => opened.includes(r.theme._id) && r.lifecycle !== "rejected")
        .map((r) => (
          <div key={r.theme._id} hidden={shown !== r.theme._id}>
            <ReadinessCheck row={r} onChanged={onChanged} onClose={() => setShown(null)} />
          </div>
        ))}
    </div>
  );
}
