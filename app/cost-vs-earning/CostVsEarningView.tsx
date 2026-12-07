"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardHeader } from "@/app/_components/ui/Card";
import { Tabs } from "@/app/_components/ui/Tabs";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { useApi } from "@/app/analytics/_components/useApi";
import { CostExtrasPanel, type ExtrasData } from "./CostExtrasPanel";
import { costExtras } from "@/lib/themes/costExtras";
import { costVsEarning, totalRow, type CostBasis, type CostVsEarningRow } from "@/lib/themes/costVsEarning";

type Lines = { build: number; presets: number; updates: number };
type CostsData = {
  themes: {
    themeId: string;
    name: string;
    live: boolean;
    cost: Lines & { total: number };
    unpricedHours: number;
    fixedDays: number;
    byMonth: { month: string; cost: number }[];
    monthLines: (Lines & { month: string })[];
  }[];
};
type SalesData = { months: string[]; themeMonths: { themeId: string; themeName: string; month: string; net: number; netSales: number }[] };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const RATE_KEY = "cost-vs-earning:inr-per-usd";
const DEFAULT_RATE = 86;

const STATE: Record<CostVsEarningRow["state"], { label: string; cls: string }> = {
  paid_back: { label: "Paid back", cls: "bg-status-success-bg text-status-success-text" },
  not_yet: { label: "Not yet", cls: "bg-status-warning-bg text-status-warning-text" },
  no_cost: { label: "No cost recorded", cls: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" },
  no_sales: { label: "No sales in period", cls: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" },
};

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  const color = tone === "good" ? "text-status-success-text" : tone === "bad" ? "text-status-danger-text" : "text-zinc-950 dark:text-zinc-50";
  return (
    <Card>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
    </Card>
  );
}

export function CostVsEarningView() {
  const costs = useApi<CostsData>("/api/costs");
  const sales = useApi<SalesData>("/api/sales/summary");
  const extras = useApi<ExtrasData>("/api/cost-extras");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [basis, setBasis] = useState<CostBasis>("all");
  const [rate, setRate] = useState(DEFAULT_RATE);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem(RATE_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the saved rate once after the first render (no localStorage on the server)
    if (saved > 0) setRate(saved);
  }, []);

  const months = useMemo(() => [...(sales.data?.months ?? [])].sort(), [sales.data]);
  const extrasMap = useMemo(() => {
    if (!sales.data || !extras.data) return undefined;
    const s = extras.data.settings;
    return costExtras({
      sales: sales.data.themeMonths.map((m) => ({ themeId: m.themeId, month: m.month, netSales: m.netSales })),
      adSpend: extras.data.adSpend.map((a) => ({ themeId: a.themeId, month: a.month, usd: a.amountUsd })),
      adsManagerThemeIds: new Set(s.adsManagerThemeIds ?? extras.data.defaultAdsManagerThemeIds),
      adsManagerMonthlyUsd: (s.adsManagerMonthlyInr ?? 0) / rate,
      commissionPerSaleUsd: (s.commissionPerSaleInr ?? 0) / rate,
      from: from || null,
      to: to || null,
    });
  }, [sales.data, extras.data, rate, from, to]);
  const rows = useMemo(
    () =>
      costs.data && sales.data
        ? costVsEarning(
            costs.data.themes.map((t) => ({
              themeId: t.themeId,
              name: t.name,
              live: t.live,
              total: t.cost.total,
              lines: { build: t.cost.build, presets: t.cost.presets, updates: t.cost.updates },
              unpricedHours: t.unpricedHours,
              fixedDays: t.fixedDays,
              byMonth: t.byMonth,
              monthLines: t.monthLines,
            })),
            sales.data.themeMonths,
            { from: from || null, to: to || null, inrPerUsd: rate, basis, extras: extrasMap }
          )
        : [],
    [costs.data, sales.data, from, to, rate, basis, extrasMap]
  );
  const total = useMemo(() => totalRow(rows), [rows]);

  const columns: TableColumn<CostVsEarningRow>[] = [
    {
      key: "theme",
      header: "Theme",
      render: (r) => (
        <span className="font-medium text-zinc-950 dark:text-zinc-50">
          {r.name}
          {!r.live && (
            <span className="ml-2 rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800">Under development</span>
          )}
        </span>
      ),
      sortValue: (r) => r.name.toLowerCase(),
    },
    ...(["build", "presets", "updates"] as const).map((k): TableColumn<CostVsEarningRow> => ({
      key: k,
      header: k === "build" ? "Theme build" : k === "presets" ? "Presets" : "Updates",
      render: (r) => (r.linesUsd[k] > 0 ? <span className="tabular-nums">{usd.format(r.linesUsd[k])}</span> : <span className="text-zinc-400">—</span>),
      sortValue: (r) => r.linesUsd[k],
      className: "text-right",
    })),
    ...(
      [
        ["adsUsd", "Google Ads"],
        ["adsManagerUsd", "Ads work"],
        ["commissionUsd", "Commission"],
      ] as const
    ).map(([k, header]): TableColumn<CostVsEarningRow> => ({
      key: k,
      header,
      render: (r) => (r[k] !== 0 ? <span className="tabular-nums">{usd.format(r[k])}</span> : <span className="text-zinc-400">—</span>),
      sortValue: (r) => r[k],
      className: "text-right",
    })),
    {
      key: "cost",
      header: basis === "all" ? "Total cost" : "Total cost in period",
      render: (r) => (
        <span className="tabular-nums">
          <span className="font-semibold">{usd.format(r.totalUsd)}</span>
          <span className="block text-xs text-zinc-500">{inr.format(Math.round(r.totalUsd * rate))}</span>
          {(r.unpricedHours > 0 || r.fixedDays > 0) && (
            <span className="block text-xs text-status-warning-text" title="Work with no salary entered, or days entered by hand with no person, is not priced">
              {[r.unpricedHours > 0 ? `${r.unpricedHours} h not priced` : "", r.fixedDays > 0 ? `${r.fixedDays} d unpriced` : ""].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
      ),
      sortValue: (r) => r.totalUsd,
      className: "text-right",
    },
    {
      key: "earned",
      header: "Earned (net)",
      render: (r) => <span className="tabular-nums">{usd.format(r.earnedUsd)}</span>,
      sortValue: (r) => r.earnedUsd,
      className: "text-right",
    },
    {
      key: "result",
      header: "Earned minus cost",
      render: (r) => (
        <span className={`font-semibold tabular-nums ${r.resultUsd >= 0 ? "text-status-success-text" : "text-status-danger-text"}`}>
          {usd.format(r.resultUsd)}
        </span>
      ),
      sortValue: (r) => r.resultUsd,
      className: "text-right",
    },
    {
      key: "return",
      header: "Earned / cost",
      render: (r) => (r.returnPct === null ? <span className="text-zinc-400">—</span> : <span className="tabular-nums">{r.returnPct}%</span>),
      sortValue: (r) => r.returnPct ?? -1,
      className: "text-right",
    },
    {
      key: "state",
      header: "Status",
      render: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATE[r.state].cls}`}>{STATE[r.state].label}</span>,
      sortValue: (r) => STATE[r.state].label,
    },
  ];

  const loading = costs.loading || sales.loading;
  const error = costs.error ?? sales.error ?? extras.error;
  const select = "rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm";

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader title="Sales period" description="Earnings are the net share of the sales in these months. Leave both on All to count every sale." />
        <div className="flex flex-wrap items-end gap-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-zinc-500">From</span>
            <select className={select} value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="">All</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-zinc-500">To</span>
            <select className={select} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">All</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-zinc-500">INR per USD (costs are in rupees)</span>
            <input
              type="number"
              min={1}
              step={0.5}
              className={`${select} w-28`}
              value={rate}
              onChange={(e) => {
                const v = Number(e.target.value);
                setRate(v);
                if (v > 0) window.localStorage.setItem(RATE_KEY, String(v));
              }}
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-zinc-500">Cost counted</span>
            <Tabs
              label="Cost basis"
              variant="chips"
              size="sm"
              items={[
                { id: "all", label: "All cost to make", title: "Everything the theme cost, whenever the hours were worked" },
                { id: "period", label: "Cost worked in the period", title: "Only the hours worked in the months above" },
              ]}
              activeId={basis}
              onSelect={(id) => setBasis(id as CostBasis)}
            />
          </div>
        </div>
      </Card>

      {extras.data && <CostExtrasPanel key={JSON.stringify(extras.data.settings) + extras.data.adSpend.length} data={extras.data} onChanged={extras.reload} />}
      {error && <p className="text-sm text-status-danger-text">{error}</p>}
      {loading && !rows.length ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Cost" value={usd.format(total.costUsd)} />
            <Stat label="Earned (net)" value={usd.format(total.earnedUsd)} />
            <Stat label="Earned minus cost" value={usd.format(total.resultUsd)} tone={total.resultUsd >= 0 ? "good" : "bad"} />
            <Stat label="Earned / cost" value={total.returnPct === null ? "—" : `${total.returnPct}%`} />
          </div>
          <Card>
            <ResponsiveTable columns={columns} rows={rows} rowKey={(r) => r.themeId} emptyMessage="No cost or sales found for this period." />
            <p className="mt-3 text-xs text-zinc-500">
              Cost = everything the theme took: theme build, preset work and update work (all cost to make, or only what was worked in the period), plus the
              sales period&apos;s Google Ads spend, the ads manager&apos;s share and the commission (always for the period). Hours are each at the
              reporter&apos;s hourly cost (salary / 221 h) plus any per-live commission, in INR, converted at {rate} INR per USD. Earned = the net share column
              of the sales sheets (sales minus refunds, after the store&apos;s fee). Work with no salary entered, and old days entered by hand with no person,
              are not priced (shown in orange), so a theme built before reports began shows a low cost.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
