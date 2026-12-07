"use client";

import { useState } from "react";
import { Card, CardHeader } from "@/app/_components/ui/Card";
import { Button } from "@/app/_components/ui/Button";

export type ExtrasData = {
  settings: { adsManagerMonthlyInr: number | null; commissionPerSaleInr: number | null; adsManagerThemeIds: string[] | null };
  defaultAdsManagerThemeIds: string[];
  themes: { themeId: string; name: string; live: boolean }[];
  adSpend: { id: string; themeId: string; month: string; amountUsd: number; source: string; note: string }[];
};

const input = "rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm";
const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => {
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Request failed (${r.status}).`);
  });

/** Pay settings and Google Ads spend for Cost vs Earning. The amounts are saved in the database, never in the code. */
export function CostExtrasPanel({ data, onChanged }: { data: ExtrasData; onChanged: () => void }) {
  const [monthly, setMonthly] = useState(String(data.settings.adsManagerMonthlyInr ?? ""));
  const [perSale, setPerSale] = useState(String(data.settings.commissionPerSaleInr ?? ""));
  const [themeIds, setThemeIds] = useState<Set<string>>(new Set(data.settings.adsManagerThemeIds ?? data.defaultAdsManagerThemeIds));
  const [spendTheme, setSpendTheme] = useState(data.themes[0]?.themeId ?? "");
  const [spendMonth, setSpendMonth] = useState("");
  const [spendUsd, setSpendUsd] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const names = new Map(data.themes.map((t) => [t.themeId, t.name]));

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      setMsg(ok);
      onChanged();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    }
  };
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  return (
    <Card>
      <CardHeader
        title="Ads and pay"
        description="Amounts are saved in the database. The ads manager's monthly pay is split over their themes by each theme's ad spend that month; the commission is per net sale and skips a theme's first month of sales."
      />
      <div className="flex flex-wrap items-end gap-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-zinc-500">Ads manager, INR per month</span>
          <input className={`${input} w-32`} type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-zinc-500">Commission, INR per sale</span>
          <input className={`${input} w-32`} type="number" min={0} value={perSale} onChange={(e) => setPerSale(e.target.value)} />
        </label>
        <Button
          onClick={() =>
            run(
              () =>
                send("PUT", "/api/cost-extras", { adsManagerMonthlyInr: num(monthly), commissionPerSaleInr: num(perSale), adsManagerThemeIds: [...themeIds] }),
              "Saved."
            )
          }
        >
          Save
        </Button>
        {msg && <span className="text-xs text-zinc-500">{msg}</span>}
      </div>
      <div className="mt-4">
        <p className="mb-1 text-xs text-zinc-500">Themes the ads manager works on (default: Vowel Web themes sold before Voltix)</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {data.themes.map((t) => (
            <label key={t.themeId} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={themeIds.has(t.themeId)}
                onChange={(e) => {
                  const next = new Set(themeIds);
                  if (e.target.checked) next.add(t.themeId);
                  else next.delete(t.themeId);
                  setThemeIds(next);
                }}
              />
              {t.name}
            </label>
          ))}
        </div>
      </div>

      <div className="mt-6 border-t border-border-subtle pt-4">
        <p className="mb-2 text-sm font-medium text-zinc-950 dark:text-zinc-50">Google Ads spend</p>
        <p className="mb-3 text-xs text-zinc-500">
          Google Ads is not connected yet, so type each theme&apos;s monthly spend in USD. Once the connection is added, its numbers fill the same table.
        </p>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <select className={input} value={spendTheme} onChange={(e) => setSpendTheme(e.target.value)} aria-label="Theme">
            {data.themes.map((t) => (
              <option key={t.themeId} value={t.themeId}>
                {t.name}
              </option>
            ))}
          </select>
          <input className={input} type="month" value={spendMonth} onChange={(e) => setSpendMonth(e.target.value)} aria-label="Month" />
          <input
            className={`${input} w-28`}
            type="number"
            min={0}
            placeholder="USD"
            value={spendUsd}
            onChange={(e) => setSpendUsd(e.target.value)}
            aria-label="Spend in USD"
          />
          <Button
            onClick={() =>
              run(async () => {
                await send("POST", "/api/cost-extras", { themeId: spendTheme, month: spendMonth, amountUsd: num(spendUsd) });
                setSpendUsd("");
              }, "Ad spend saved.")
            }
          >
            Add spend
          </Button>
        </div>
        {data.adSpend.length > 0 && (
          <ul className="mt-3 max-h-48 divide-y divide-border-subtle overflow-auto text-sm">
            {data.adSpend.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-1">
                <span>
                  {names.get(a.themeId) ?? "Theme"} · {a.month} · ${a.amountUsd.toLocaleString("en-US")}{" "}
                  <span className="text-xs text-zinc-500">({a.source === "google_ads" ? "Google Ads" : "typed"})</span>
                </span>
                <button
                  className="text-xs text-status-danger-text hover:underline"
                  onClick={() => run(() => send("DELETE", `/api/cost-extras?id=${a.id}`), "Removed.")}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
