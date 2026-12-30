import type { ReactNode } from "react";

// The table cells and group heading shared by the Themes page's live, not-live-yet and rejected tables.

/**
 * Column widths in rem. The live table and the Not live yet table below it share this one grid, so their columns line up: the live
 * table's Version sits where the other has Demo store, and its Last update spans the other's Version and Last check.
 */
export const GRID = { theme: 8, status: 11.5, demoStore: 9.75, version: 5.25, lastCheck: 7, health: 8, results: 9.25, actions: 7.75 } as const;

export type CheckTotals = { total: number; passed: number; failed: number; warnings: number; notTested: number };

export function healthPercent(totals: CheckTotals | null): number | null {
  if (!totals || totals.total === 0) return null;
  return Math.round((totals.passed / totals.total) * 100);
}

export function healthTone(percent: number) {
  if (percent >= 90) return "text-status-pass-text";
  if (percent >= 70) return "text-status-warning-text";
  return "text-status-fail-text";
}

export function HealthCell({ totals }: { totals: CheckTotals | null }) {
  const pct = healthPercent(totals);
  if (pct === null) return <span className="text-zinc-400">—</span>;
  return (
    <span className={`inline-flex items-center gap-2 ${healthTone(pct)}`}>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700" aria-hidden>
        <span className="block h-full rounded-full bg-current" style={{ width: `${pct}%` }} />
      </span>
      <span className="text-xs font-semibold tabular-nums">{pct}%</span>
    </span>
  );
}

export function ResultsCell({ totals }: { totals: CheckTotals | null }) {
  if (!totals) return <span className="text-zinc-400">—</span>;
  return (
    <span className="inline-flex gap-1.5 whitespace-nowrap text-center text-xs font-medium tabular-nums">
      <span className="min-w-9 rounded-md bg-status-pass-bg px-1.5 py-0.5 text-status-pass-text" title="Passed">
        {totals.passed}
      </span>
      <span className="min-w-9 rounded-md bg-status-fail-bg px-1.5 py-0.5 text-status-fail-text" title="Failed">
        {totals.failed}
      </span>
      <span className="min-w-9 rounded-md bg-status-warning-bg px-1.5 py-0.5 text-status-warning-text" title="Warnings">
        {totals.warnings}
      </span>
    </span>
  );
}

export function AuthorHeader({ author, count, note }: { author: string; count: number; note?: ReactNode }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{author}</span>
      <span className="text-xs text-zinc-500">
        {count} {count === 1 ? "theme" : "themes"}
      </span>
      {note}
    </span>
  );
}
