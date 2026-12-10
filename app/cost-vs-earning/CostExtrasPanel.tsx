"use client";

import { useState } from "react";
import { Card, CardHeader } from "@/app/_components/ui/Card";
import { Button } from "@/app/_components/ui/Button";

export type ExtrasData = {
  themes: { themeId: string; name: string; live: boolean }[];
  adSpend: { id: string; themeId: string; month: string; amountUsd: number; source: string }[];
  /** Per theme for the chosen sales period; the pay behind serviceTeamUsd is worked out on the server and never sent. */
  extras: { themeId: string; adsUsd: number; serviceTeamUsd: number }[];
};

const input = "rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm";
const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => {
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Request failed (${r.status}).`);
  });

/** Monthly Google Ads spend per theme (typed for now; the Google Ads connection will fill the same table). */
export function CostExtrasPanel({ data, onChanged }: { data: ExtrasData; onChanged: () => void }) {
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

  return (
    <details className="rounded-lg border border-border-subtle">
      <summary className="cursor-pointer select-none px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400">Google Ads spend per theme and month</summary>
      <div className="border-t border-border-subtle px-4 py-4">
        <Card className="border-0 p-0">
          <CardHeader
            title="Google Ads spend"
            description="Google Ads spend is read automatically from Settings > Google Ads (shown below as Google Ads), or imported from a report file with scripts/import-google-ads.ts. Type a theme's monthly spend here only for a month with no data; a typed and a Google Ads amount for the same month would count twice."
          />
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
                  await send("POST", "/api/cost-extras", {
                    themeId: spendTheme,
                    month: spendMonth,
                    amountUsd: spendUsd.trim() === "" ? null : Number(spendUsd),
                  });
                  setSpendUsd("");
                }, "Ad spend saved.")
              }
            >
              Add spend
            </Button>
            {msg && <span className="text-xs text-zinc-500">{msg}</span>}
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
        </Card>
      </div>
    </details>
  );
}
