"use client";

import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";

export type TableColumn<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
  // Width in rem, on every column or on none. The columns then keep their places whatever rows are showing; without it the browser
  // sizes them from the visible rows, so they move when a group opens. The first column is at least this wide and takes what is left.
  width?: number;
  // Present only on sortable columns — the raw comparable value for this
  // row (not the rendered node), so text-with-formatting columns can still
  // sort correctly (e.g. sort by a raw Date while rendering a formatted string).
  sortValue?: (row: T) => string | number;
};

/**
 * A table on wide viewports, stacked key/value cards on narrow ones — per
 * the requirement that tables "transform appropriately rather than simply
 * overflowing the viewport." Optional per-column sorting; optional row
 * click (used where a row navigates or selects, e.g. Audit History).
 */
export function ResponsiveTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  emptyMessage,
  theadClassName,
  rowClassName,
  pageSize,
  compact,
  groupBy,
}: {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  // Defaults to the plain neutral header every other table already uses;
  // pass a tinted variant (e.g. "bg-primary-tint text-primary-tint-text")
  // for a page that wants a more colorful header without changing every
  // other table in the app that shares this component.
  theadClassName?: string;
  // Per-row extra classes (e.g. a colored left border to flag a row that
  // needs attention) — applied to both the desktop <tr> and the mobile
  // stacked card, so a "highlighted box" reads the same at every width.
  rowClassName?: (row: T) => string;
  // Opt-in: once `rows` exceeds this count, the table splits into pages of
  // this size with Prev/Next controls instead of rendering every row at
  // once. Omitted (the default everywhere else) means no pagination at
  // all — unaffected callers keep rendering every row exactly as before.
  pageSize?: number;
  // Tighter cell padding and smaller text for dense tables that should fit one screen.
  compact?: boolean;
  // Opt-in: rows are shown under one heading per group, in `order` (every key of a row must be listed there). The groups are
  // an accordion: all start closed and opening one closes the other (owner 2026-12-30). Sorting applies within each group.
  // Not meant to be combined with pageSize.
  groupBy?: { key: (row: T) => string; order: readonly string[]; header: (key: string, rows: T[]) => ReactNode };
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const sortValue = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = sortValue(a);
      const bv = sortValue(b);
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [rows, sortKey, sortDir, columns]);

  const pageCount = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  // Clamped rather than stored pre-clamped — a shorter `rows` arriving after
  // a refetch (or a page the user was already past) shouldn't strand them on
  // a blank page.
  const currentPage = Math.min(page, pageCount - 1);
  const paged = pageSize ? sorted.slice(currentPage * pageSize, currentPage * pageSize + pageSize) : sorted;

  const groups: { key: string | null; rows: T[] }[] = groupBy
    ? groupBy.order.map((key) => ({ key, rows: paged.filter((row) => groupBy.key(row) === key) })).filter((g) => g.rows.length > 0)
    : [{ key: null, rows: paged }];

  const fixed = columns.every((c) => c.width !== undefined);
  const cell = compact ? "px-2.5 py-2" : fixed ? "px-3 py-3 last:pr-4" : "px-4 py-3";
  // In a grouped table the first column starts under the group's name, past its arrow.
  const indent = (index: number) => (groupBy && index === 0 ? "pl-10" : "");

  const isOpen = (key: string | null) => key === null || openGroup === key;

  const groupToggle = (key: string, groupRows: T[]) => (
    <button
      type="button"
      onClick={() => setOpenGroup(isOpen(key) ? null : key)}
      aria-expanded={isOpen(key)}
      className="flex w-full items-center gap-2 px-4 py-3 text-left"
    >
      <ChevronRight className={`h-4 w-4 shrink-0 text-primary transition-transform ${isOpen(key) ? "rotate-90" : ""}`} aria-hidden />
      {groupBy?.header(key, groupRows)}
    </button>
  );

  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(0);
  }

  // A clickable row can also be opened from the keyboard (Enter or Space on the row itself, not on a control inside it).
  const rowKeys = (row: T) =>
    onRowClick
      ? {
          tabIndex: 0,
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              onRowClick(row);
            }
          },
        }
      : {};

  if (rows.length === 0) {
    return <p className="text-sm text-zinc-500">{emptyMessage ?? "Nothing to show."}</p>;
  }

  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border border-border-subtle sm:block">
        <table
          className={`w-full text-left ${compact ? "text-xs" : "text-sm"} ${fixed ? "table-fixed" : ""}`}
          style={fixed ? { minWidth: `${columns.reduce((sum, c) => sum + (c.width ?? 0), 0)}rem` } : undefined}
        >
          {fixed && (
            <colgroup>
              {columns.map((c, i) => (
                <col key={c.key} style={i === 0 ? undefined : { width: `${c.width}rem` }} />
              ))}
            </colgroup>
          )}
          <thead className={`border-b border-border-subtle text-xs uppercase ${theadClassName ?? "bg-surface-muted text-zinc-500"}`}>
            <tr>
              {columns.map((c, i) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={c.sortValue ? (sortKey === c.key ? (sortDir === "asc" ? "ascending" : "descending") : "none") : undefined}
                  className={`${cell} ${indent(i)} font-medium ${c.className ?? ""}`}
                >
                  {c.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(c.key)}
                      className="inline-flex items-center gap-1 uppercase hover:text-zinc-800 dark:hover:text-zinc-200"
                    >
                      {c.header}
                      {sortKey === c.key &&
                        (sortDir === "asc" ? <ChevronUp className="h-3 w-3" aria-hidden /> : <ChevronDown className="h-3 w-3" aria-hidden />)}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.key ?? "all"}>
                {groupBy && g.key !== null && (
                  <tr className="border-b border-border-subtle bg-surface-muted">
                    <th scope="colgroup" colSpan={columns.length} className="p-0 text-left font-normal normal-case">
                      {groupToggle(g.key, g.rows)}
                    </th>
                  </tr>
                )}
                {(isOpen(g.key) ? g.rows : []).map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    {...rowKeys(row)}
                    className={`border-b border-border-subtle last:border-0 ${
                      onRowClick ? "cursor-pointer hover:bg-black/[.02] dark:hover:bg-white/[.03]" : ""
                    } ${rowClassName?.(row) ?? ""}`}
                  >
                    {columns.map((c, i) => (
                      <td key={c.key} className={`${cell} ${indent(i)} ${compact ? "align-top" : ""} ${c.className ?? ""}`}>
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 sm:hidden">
        {groups.map((g) => (
          <Fragment key={g.key ?? "all"}>
            {groupBy && g.key !== null && <div className="rounded-lg border border-border-subtle bg-surface-muted">{groupToggle(g.key, g.rows)}</div>}
            {(isOpen(g.key) ? g.rows : []).map((row) => (
              <div
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                {...rowKeys(row)}
                className={`rounded-lg border border-border-subtle p-4 ${onRowClick ? "cursor-pointer" : ""} ${rowClassName?.(row) ?? ""}`}
              >
                {columns.map((c) => (
                  <div key={c.key} className="flex items-center justify-between gap-3 py-1 text-sm first:pt-0 last:pb-0">
                    <span className="text-xs uppercase text-zinc-500">{c.header}</span>
                    <span className="text-right">{c.render(row)}</span>
                  </div>
                ))}
              </div>
            ))}
          </Fragment>
        ))}
      </div>

      {pageSize && sorted.length > pageSize && (
        <div className="flex items-center justify-between gap-3 pt-3 text-sm text-zinc-500">
          <span>
            Page {currentPage + 1} of {pageCount}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle px-2 py-1 hover:bg-black/[.02] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:hover:bg-white/[.03] dark:disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              disabled={currentPage >= pageCount - 1}
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle px-2 py-1 hover:bg-black/[.02] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:hover:bg-white/[.03] dark:disabled:hover:bg-transparent"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
