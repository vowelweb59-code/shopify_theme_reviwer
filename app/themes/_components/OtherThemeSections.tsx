"use client";

import { useState } from "react";
import Link from "next/link";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { Tabs } from "@/app/_components/ui/Tabs";
import { formatDateOnly as formatDate } from "@/app/_components/formatDate";
import { AUTHOR_ORDER, authorForTheme } from "@/lib/themes/authors";
import type { DemoSighting, Lifecycle } from "@/lib/themes/lifecycle";
import { ReadinessCheck, type CheckableTheme } from "./ReadinessCheck";
import { AuthorHeader, HealthCell, ResultsCell, healthPercent, type CheckTotals } from "./themeCells";

export type OtherThemeRow = CheckableTheme & {
  lifecycle: Lifecycle;
  statusLabel: string;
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
  className: "w-[18%]",
  render: (r) => (
    <Link href={`/themes/${r.theme._id}`} className="font-semibold text-zinc-950 hover:text-primary hover:underline dark:text-zinc-50">
      {r.theme.name}
    </Link>
  ),
  sortValue: (r) => r.theme.name,
};

const statusColumn: TableColumn<OtherThemeRow> = {
  key: "status",
  header: "Status",
  render: (r) => (
    <span
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[r.statusLabel] ?? "bg-primary-tint text-primary-tint-text"}`}
    >
      {r.statusLabel}
    </span>
  ),
  sortValue: (r) => r.statusLabel,
};

const demoStoreColumn: TableColumn<OtherThemeRow> = {
  key: "demoStore",
  header: "Demo store",
  render: (r) =>
    r.demoStores.length === 0 ? (
      empty
    ) : (
      <span className="flex flex-col gap-0.5 text-xs">
        {r.demoStores.map((d) => (
          <span key={d.store} className="whitespace-nowrap">
            <a href={d.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
              {d.store.replace("theme-store-", "")} ↗
            </a>{" "}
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
  { key: "results", header: "Pass / Fail / Warn", render: (r) => <ResultsCell totals={r.checkTotals} /> },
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

/** Themes not on the Theme Store: a filter between those handed to Shopify and those still being built. */
export function NotLiveSection({ rows, onChanged }: { rows: OtherThemeRow[]; onChanged: () => void }) {
  const [chosen, setChosen] = useState<"uploaded" | "development" | null>(null);
  // Panels opened so far stay mounted when closed, so a check that is running keeps its progress.
  const [opened, setOpened] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);

  const uploaded = rows.filter((r) => r.lifecycle === "uploaded");
  const development = rows.filter((r) => r.lifecycle === "development");
  const view = chosen ?? (uploaded.length > 0 ? "uploaded" : "development");

  const columns: TableColumn<OtherThemeRow>[] = [
    themeColumn,
    statusColumn,
    ...(view === "uploaded" ? [demoStoreColumn] : []),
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
          Uploaded themes are with Shopify: seen on an ops demo store (checked hourly) or marked uploaded on their project. A theme moves to the live table by
          itself once it is on the Theme Store.
        </p>
      </div>
      <Tabs
        label="Themes not live yet"
        items={[
          { id: "uploaded", label: "Uploaded", count: uploaded.length },
          { id: "development", label: "Under development", count: development.length },
        ]}
        activeId={view}
        onSelect={(id) => setChosen(id as "uploaded" | "development")}
      />
      <AuthorTable
        key={view}
        rows={view === "uploaded" ? uploaded : development}
        columns={columns}
        emptyMessage={view === "uploaded" ? "No theme is uploaded and waiting to go live." : "No theme is under development. Add one with “Add Theme”."}
      />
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

export function RejectedSection({ rows }: { rows: OtherThemeRow[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">Rejected themes</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Themes whose build project is Rejected, or that were closed. Change the project&apos;s status to bring one back.
        </p>
      </div>
      <AuthorTable
        rows={rows}
        columns={[themeColumn, statusColumn, ...resultColumns, { key: "actions", header: "", className: "text-right", render: openLink }]}
        emptyMessage="No theme is rejected."
      />
    </div>
  );
}
