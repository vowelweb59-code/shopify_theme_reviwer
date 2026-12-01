"use client";

import { industryLabel } from "@/lib/themes/industries";
import { MonthMatrix, SalesCell, SectionTitle, formatCount, formatMoney, shareOf, type SalesSummary } from "./shared";

type PresetRow = SalesSummary["presets"][number];

const UNALLOCATED = "Unknown"; // the preset name the data uses when a store's preset could not be determined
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
        description={`One table per theme. The last row of each table, "Unallocated sales", is what could not be given to a preset: the store is closed, switched to another theme, or its preset could not be read from its live storefront (see the Stores tab).`}
      />
      {themes.length === 0 && <p className="text-sm text-zinc-500">No sales imported yet.</p>}
      {themes.map((themeId) => (
        <ThemePresets key={themeId} data={data} themeId={themeId} />
      ))}
    </div>
  );
}

function ThemePresets({ data, themeId }: { data: SalesSummary; themeId: string }) {
  const theme = data.themes.find((t) => t.themeId === themeId)!;
  const rows = data.presets.filter((p) => p.themeId === themeId);
  const presets = rows.filter((r) => r.preset !== UNALLOCATED).sort((a, b) => b.gross - a.gross || b.netSales - a.netSales);
  const unallocated = rows.find((r) => r.preset === UNALLOCATED) ?? null;
  const total = theme.netSales;
  const months = data.presetMonths
    .filter((r) => r.key.startsWith(`${themeId}|`))
    .map((r) => {
      const preset = r.key.slice(themeId.length + 1);
      return { ...r, label: preset === UNALLOCATED ? "Unallocated sales" : preset };
    })
    .sort((a, b) => Number(a.label === "Unallocated sales") - Number(b.label === "Unallocated sales") || b.total.netSales - a.total.netSales);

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
            <UnallocatedLine r={unallocated} total={total} />
          </tbody>
        </table>
      </div>
      <details className="group">
        <summary className="cursor-pointer text-sm text-primary hover:underline">Month by month</summary>
        <div className="mt-2">
          <MonthMatrix rows={months} months={data.months} rowHeader="Preset" emptyMessage="No sales in these months." />
        </div>
      </details>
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
function UnallocatedLine({ r, total }: { r: PresetRow | null; total: number }) {
  const reasons = r?.category ? industryLabel(r.category) : "";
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
