"use client";

import { useState } from "react";
import { DROPPED, PASSWORD, REFUND, STORE_CLOSED, UNKNOWN } from "@/lib/sales/allocate";
import { industryLabel } from "@/lib/themes/industries";
import { PresetBars, PresetDonut, PresetMonthly, type ChartItem, type Metric } from "./PresetCharts";
import { MonthMatrix, SalesCell, SectionTitle, formatCount, formatMoney, shareOf, type SalesSummary } from "./shared";

type PresetRow = SalesSummary["presets"][number];

const UNALLOCATED = UNKNOWN; // the preset name the data uses when a store's preset could not be determined
const TH = "px-3 py-2 font-medium";

/**
 * Sales by preset, one table per theme (owner 2026-12-01): each theme's presets, biggest first, and as the LAST row the sales that
 * could not be given to a preset (the store is closed, switched to another theme, or its preset could not be read). Shares are of
 * that theme's own sales. A collapsed month-by-month table sits under each.
 */
export function PresetsTab({ data }: { data: SalesSummary; multiTheme: boolean }) {
  const order = data.themes.map((t) => t.themeId);
  const themes = order.filter((id) => data.presets.some((p) => p.themeId === id));
  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        title="Sales by preset"
        description={`One table per theme. "Dropped" is sales whose store now runs a theme that is not ours; "Password protected" is stores behind a Shopify password page; "Store closed" is closed stores. "Refunds" is every refund of the theme, kept out of the presets. The last row, "Unallocated sales", is what could not be given to a preset: its preset could not be read from its live storefront (see the Stores tab). A store that has since bought another of our themes stays counted under this theme's main preset.`}
      />
      {themes.length === 0 && <p className="text-sm text-zinc-500">No sales imported yet.</p>}
      {themes.map((themeId) => (
        <ThemePresets key={themeId} data={data} themeId={themeId} />
      ))}
    </div>
  );
}

type View = "table" | "bars" | "donut" | "monthly";
const VIEWS: { id: View; label: string }[] = [
  { id: "table", label: "Table" },
  { id: "bars", label: "Bars" },
  { id: "donut", label: "Share" },
  { id: "monthly", label: "Monthly" },
];

/** Month table order: presets first, then Dropped, then Unallocated sales last. */
const rank = (label: string) =>
  label === "Unallocated sales"
    ? 3
    : label === "Refunds"
      ? 2
      : label === "Store closed"
        ? 1.7
        : label === "Password protected"
          ? 1.5
          : label.startsWith("Dropped")
            ? 1
            : 0;

function ThemePresets({ data, themeId }: { data: SalesSummary; themeId: string }) {
  const theme = data.themes.find((t) => t.themeId === themeId)!;
  const rows = data.presets.filter((p) => p.themeId === themeId);
  const presets = rows
    .filter((r) => r.preset !== UNALLOCATED && r.preset !== DROPPED && r.preset !== PASSWORD && r.preset !== STORE_CLOSED && r.preset !== REFUND)
    .sort((a, b) => b.netSales - a.netSales || b.gross - a.gross);
  const unallocated = rows.find((r) => r.preset === UNALLOCATED) ?? null;
  const dropped = rows.find((r) => r.preset === DROPPED) ?? null;
  const password = rows.find((r) => r.preset === PASSWORD) ?? null;
  const closed = rows.find((r) => r.preset === STORE_CLOSED) ?? null;
  const refunds = rows.find((r) => r.preset === REFUND) ?? null;
  const total = theme.netSales;
  const stuck = data.unallocatedStores.filter((x) => x.themeId === themeId);
  // Every row together must equal the theme's total (presets + Dropped + Password protected + Store closed + Refunds + Unallocated).
  const rowSales = rows.reduce((n, r) => n + r.netSales, 0);
  const rowGross = Math.round(rows.reduce((n, r) => n + r.gross, 0) * 100) / 100;
  const matches = rowSales === total && Math.abs(rowGross - theme.gross) < 0.01;
  const months = data.presetMonths
    .filter((r) => r.key.startsWith(`${themeId}|`))
    .map((r) => {
      const preset = r.key.slice(themeId.length + 1);
      return {
        ...r,
        label:
          preset === UNALLOCATED
            ? "Unallocated sales"
            : preset === DROPPED
              ? "Dropped (now on another theme)"
              : preset === PASSWORD
                ? "Password protected"
                : preset === STORE_CLOSED
                  ? "Store closed"
                  : preset === REFUND
                    ? "Refunds"
                    : preset,
      };
    })
    .sort((a, b) => rank(a.label) - rank(b.label) || b.total.netSales - a.total.netSales);

  const [view, setView] = useState<View>("table");
  const [metric, setMetric] = useState<Metric>("sales");
  const items: ChartItem[] = [
    ...presets.map((r) => ({ label: r.preset, sales: r.netSales, revenue: r.gross, kind: "preset" as const })),
    ...(dropped ? [{ label: "Dropped (now on another theme)", sales: dropped.netSales, revenue: dropped.gross, kind: "dropped" as const }] : []),
    ...(closed ? [{ label: "Store closed", sales: closed.netSales, revenue: closed.gross, kind: "closed" as const }] : []),
    ...(password ? [{ label: "Password protected", sales: password.netSales, revenue: password.gross, kind: "password" as const }] : []),
    ...(unallocated ? [{ label: "Unallocated sales", sales: unallocated.netSales, revenue: unallocated.gross, kind: "unallocated" as const }] : []),
  ];

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">{theme.themeName}</h3>
        <p className="text-sm text-zinc-500">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">{formatCount(total)}</span> sales ·{" "}
          <span className="font-medium text-zinc-800 dark:text-zinc-200">{formatMoney(theme.gross)}</span> revenue · {presets.length} preset
          {presets.length === 1 ? "" : "s"}
          {unallocated && <> · {shareOf(unallocated.netSales, total)} unallocated</>}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={`${theme.themeName} view`} className="inline-flex overflow-hidden rounded-full border border-border-subtle text-xs">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
              className={`px-3 py-1 ${view === v.id ? "bg-primary-tint font-medium text-primary-tint-text" : "text-zinc-600 hover:bg-surface-muted dark:text-zinc-400"}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        {view !== "table" && (
          <div role="group" aria-label="Measure" className="inline-flex overflow-hidden rounded-full border border-border-subtle text-xs">
            {(["sales", "revenue"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={metric === m}
                onClick={() => setMetric(m)}
                className={`px-3 py-1 ${metric === m ? "bg-primary-tint font-medium text-primary-tint-text" : "text-zinc-600 hover:bg-surface-muted dark:text-zinc-400"}`}
              >
                {m === "sales" ? "Sales" : "Revenue"}
              </button>
            ))}
          </div>
        )}
      </div>
      {view === "bars" && <PresetBars items={items} metric={metric} />}
      {view === "donut" && <PresetDonut items={items} metric={metric} />}
      {view === "monthly" && <PresetMonthly items={items} rows={months.filter((m) => m.label !== "Refunds")} months={data.months} metric={metric} />}
      {view === "table" && (
        <div className="overflow-x-auto rounded-lg border border-border-subtle">
          <table className="min-w-full border-collapse text-sm">
            <thead className="bg-surface-muted text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th scope="col" className={`${TH} text-left`}>
                  Preset
                </th>
                <th scope="col" className={`${TH} text-left`}>
                  Category
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Stores
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Sales
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Share of {theme.themeName}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {presets.map((r) => (
                <PresetLine key={r.preset} r={r} total={total} />
              ))}
              {presets.length === 0 && (
                <tr className="border-t border-border-subtle">
                  <td colSpan={6} className="px-3 py-2 text-zinc-500">
                    No preset has been identified for this theme&apos;s sales yet.
                  </td>
                </tr>
              )}
              {dropped && <DroppedLine r={dropped} total={total} />}
              {password && <PasswordLine r={password} total={total} />}
              {closed && <ClosedLine r={closed} total={total} />}
              {refunds && <RefundLine r={refunds} total={total} />}
              <UnallocatedLine r={unallocated} total={total} stores={stuck} />
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border-strong bg-surface-muted font-semibold">
                <th scope="row" className="px-3 py-2 text-left">
                  Total
                </th>
                <td className="px-3 py-2 text-xs font-normal">
                  {matches ? (
                    <span className="text-status-pass-text">Rows add up to the {theme.themeName} total</span>
                  ) : (
                    <span className="text-status-fail-text">
                      Rows add up to {formatCount(rowSales)} sales and {formatMoney(rowGross)}, but the {theme.themeName} total is {formatCount(total)} and{" "}
                      {formatMoney(theme.gross)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2" />
                <td className="px-3 py-2 text-right tabular-nums">{formatCount(rowSales)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{shareOf(rowSales, total)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatMoney(rowGross)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {view === "table" && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-primary hover:underline">Month by month</summary>
          <div className="mt-2">
            <MonthMatrix rows={months} months={data.months} rowHeader="Preset" emptyMessage="No sales in these months." />
          </div>
        </details>
      )}
    </section>
  );
}

function PresetLine({ r, total }: { r: PresetRow; total: number }) {
  return (
    <tr className="border-t border-border-subtle">
      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium text-zinc-800 dark:text-zinc-200">
        {r.preset}
      </th>
      <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">{industryLabel(r.category)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatCount(r.stores)}</td>
      <td className="px-3 py-2 text-right">
        <SalesCell m={r} />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{shareOf(r.netSales, total)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.gross)}</td>
    </tr>
  );
}

/** The closing row of a theme's table: sales no preset could be found for, with the reasons the sheet and the storefront give. */
/** Sales whose store switched to a theme that is not ours. */
function DroppedLine({ r, total }: { r: PresetRow; total: number }) {
  return (
    <tr className="border-t border-border-subtle bg-surface-muted/30">
      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium italic text-zinc-700 dark:text-zinc-300">
        Dropped
      </th>
      <td className="px-3 py-2 text-xs text-zinc-500">Store now runs a theme that is not ours</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatCount(r.stores)}</td>
      <td className="px-3 py-2 text-right">
        <SalesCell m={r} />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{shareOf(r.netSales, total)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.gross)}</td>
    </tr>
  );
}

const STATUS_WORDS: Record<string, string> = {
  password: "behind a password page",
  unavailable: "store closed",
  error: "couldn't be checked",
  pending: "not checked yet",
  live: "live, preset not recognised",
  dropped: "switched theme",
};

/** "3 behind a password page, 2 store closed" for the stores behind the Unallocated row. */
function reasonSummary(stores: { status: string }[]): string {
  const n = new Map<string, number>();
  for (const s of stores) n.set(s.status, (n.get(s.status) ?? 0) + 1);
  return [...n]
    .sort((a, b) => (a[0] === "password" ? -1 : b[0] === "password" ? 1 : b[1] - a[1]))
    .map(([status, c]) => `${c} ${STATUS_WORDS[status] ?? status}`)
    .join(", ");
}

/** Sales whose store sits behind a Shopify password page: its storefront cannot be read, so its preset is unknown. */
function PasswordLine({ r, total }: { r: PresetRow; total: number }) {
  return (
    <tr className="border-t border-border-subtle bg-surface-muted/30">
      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium italic text-zinc-700 dark:text-zinc-300">
        Password protected
      </th>
      <td className="px-3 py-2 text-xs text-zinc-500">Store is behind a password page, so its preset cannot be read</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatCount(r.stores)}</td>
      <td className="px-3 py-2 text-right">
        <SalesCell m={r} />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{shareOf(r.netSales, total)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.gross)}</td>
    </tr>
  );
}

/** Every refund of the theme (money handed back), kept out of the presets so their sales read as sold, not net. */
function RefundLine({ r, total }: { r: PresetRow; total: number }) {
  return (
    <tr className="border-t border-border-subtle bg-status-fail-bg/30">
      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium italic text-status-fail-text">
        Refunds
      </th>
      <td className="px-3 py-2 text-xs text-zinc-500">Money handed back; subtracted from the theme&apos;s total</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatCount(r.stores)}</td>
      <td className="px-3 py-2 text-right tabular-nums text-status-fail-text">-{formatCount(r.refunds)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{shareOf(r.netSales, total)}</td>
      <td className="px-3 py-2 text-right tabular-nums text-status-fail-text">{formatMoney(r.gross)}</td>
    </tr>
  );
}

/** Sales whose store is closed (Shopify says "store unavailable"), or was set to Closed by hand: one row for both. */
function ClosedLine({ r, total }: { r: PresetRow; total: number }) {
  return (
    <tr className="border-t border-border-subtle bg-surface-muted/30">
      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium italic text-zinc-700 dark:text-zinc-300">
        Store closed
      </th>
      <td className="px-3 py-2 text-xs text-zinc-500">Store is closed or unavailable</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatCount(r.stores)}</td>
      <td className="px-3 py-2 text-right">
        <SalesCell m={r} />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{shareOf(r.netSales, total)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.gross)}</td>
    </tr>
  );
}

function UnallocatedLine({ r, total, stores }: { r: PresetRow | null; total: number; stores: { status: string }[] }) {
  const reasons = stores.length ? reasonSummary(stores) : r?.category ? industryLabel(r.category) : "";
  return (
    <tr className="border-t-2 border-border-strong bg-surface-muted/60">
      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-semibold italic text-zinc-700 dark:text-zinc-300">
        Unallocated sales
      </th>
      <td className="max-w-[28rem] px-3 py-2 text-xs text-zinc-500" title={reasons}>
        {r ? reasons || "Preset could not be determined" : "—"}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{r ? formatCount(r.stores) : 0}</td>
      <td className="px-3 py-2 text-right">{r ? <SalesCell m={r} /> : <span className="tabular-nums">0</span>}</td>
      <td className="px-3 py-2 text-right tabular-nums">{r ? shareOf(r.netSales, total) : "—"}</td>
      <td className="px-3 py-2 text-right tabular-nums">{r ? formatMoney(r.gross) : formatMoney(0)}</td>
    </tr>
  );
}
