"use client";

import Link from "next/link";
import { Card, CardHeader } from "@/app/_components/ui/Card";
import { useApi } from "@/app/analytics/_components/useApi";

type Account = {
  account: string;
  currency: string;
  lifetime: number | null;
  balance: number | null;
  note: string;
  updated: string | null;
  monthSpend: number | null;
  monthBudget: number | null;
};
type Data = { month: string; sheetSaved: boolean; lastSyncAt: string | null; accounts: Account[]; themes: { name: string; usd: number }[] };

const money = (n: number | null, currency: string) =>
  n === null
    ? "—"
    : new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 0 }).format(n);
const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "never";
/** Whole days since a "YYYY-MM-DD" date (the day the script last ran for the account). */
const daysSince = (day: string | null) => (day ? Math.floor((Date.now() - new Date(`${day}T00:00:00Z`).getTime()) / 86_400_000) : null);

export function GoogleAdsView() {
  const { data, loading, error } = useApi<Data>("/api/ads/overview");

  if (error) return <p className="text-sm text-status-fail-text">{error}</p>;
  if (loading && !data) return <p className="text-sm text-zinc-500">Loading…</p>;
  if (!data) return null;

  if (data.accounts.length === 0)
    return (
      <Card>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {data.sheetSaved
            ? "The spend sheet has no account rows yet. Run the Google Ads script, then press Read sheet now in "
            : "No spend sheet is set up yet. Set one up in "}
          <Link href="/settings?tab=google-ads" className="text-primary underline">
            Settings &gt; Google Ads
          </Link>
          .
        </p>
      </Card>
    );

  const missingMonth = data.accounts.every((a) => a.monthSpend === null && a.monthBudget === null);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title="Accounts"
          description={`${monthLabel(data.month)}. Amounts are in each account's own currency. Last read from the sheet: ${when(data.lastSyncAt)}.`}
        />
        {missingMonth && (
          <p className="mb-3 rounded-md bg-status-warning-bg p-3 text-sm text-status-warning-text">
            This month&apos;s spend and budget are blank because the Google Ads script in the sheet is the older version. Copy the new script from Settings &gt;
            Google Ads, run it in Google Ads, then press Read sheet now.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-zinc-500">
                <th className="py-2 pr-4 font-medium">Account</th>
                <th className="py-2 pr-4 text-right font-medium">Current balance</th>
                <th className="py-2 pr-4 text-right font-medium">This month&apos;s spend</th>
                <th className="py-2 pr-4 text-right font-medium">This month&apos;s budget</th>
                <th className="py-2 pr-4 text-right font-medium">Budget used</th>
                <th className="py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {data.accounts.map((a) => {
                const used = a.monthSpend !== null && a.monthBudget ? Math.round((a.monthSpend / a.monthBudget) * 100) : null;
                const age = daysSince(a.updated);
                return (
                  <tr key={`${a.account}|${a.currency}`}>
                    <td className="py-2.5 pr-4 font-medium text-zinc-950 dark:text-zinc-50">
                      {a.account}
                      <span className="ml-1.5 text-xs font-normal text-zinc-500">{a.currency}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {money(a.balance, a.currency)}
                      {a.balance === null && a.note && <span className="block text-xs text-zinc-500">{a.note}</span>}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{money(a.monthSpend, a.currency)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{money(a.monthBudget, a.currency)}</td>
                    <td className={`py-2.5 pr-4 text-right tabular-nums ${used !== null && used > 100 ? "text-status-danger-text" : ""}`}>
                      {used === null ? "—" : `${used}%`}
                    </td>
                    <td className="py-2.5 text-xs text-zinc-500">
                      {a.updated ?? "—"}
                      {age !== null && age > 2 && <span className="block text-status-warning-text">{age} days old: check the script&apos;s schedule</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Budget = the daily budgets of the enabled campaigns times the days in the month (a budget shared by several campaigns counts once). A balance exists
          only for accounts with an approved account budget (monthly invoicing or prepaid); accounts on automatic payments have none.
        </p>
      </Card>

      <Card>
        <CardHeader
          title={`Spend by theme, ${monthLabel(data.month)}`}
          description="Campaigns placed on a theme, in US dollars (INR accounts at that month's rate on the 7th)."
        />
        {data.themes.length === 0 ? (
          <p className="text-sm text-zinc-500">No spend placed on a theme yet this month.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {data.themes.map((t) => (
              <li key={t.name} className="flex items-center justify-between py-2">
                <span>{t.name}</span>
                <span className="tabular-nums">{usd(t.usd)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between py-2 font-medium">
              <span>Total</span>
              <span className="tabular-nums">{usd(data.themes.reduce((n, t) => n + t.usd, 0))}</span>
            </li>
          </ul>
        )}
      </Card>
    </div>
  );
}
