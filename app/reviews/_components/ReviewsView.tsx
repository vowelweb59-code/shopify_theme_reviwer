"use client";

import { useState } from "react";
import { useApi } from "@/app/analytics/_components/useApi";

type ThemeRow = { id: string; name: string; slug: string | null; customers: number };
type Review = { store: string; date: string | null; text: string; sharedBy?: number };
type Row = {
  shopDomain: string;
  shopName: string;
  shopEmail: string;
  country: string;
  firstBought: string;
  sales: number;
  refunds: number;
  review: Review | null;
};
type Detail = { theme: { id: string; name: string }; rows: Row[]; unmatched: Review[]; totalReviews: number; reviewError: string | null };

const fmt = (d: string | null) =>
  d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
const tab = (on: boolean) =>
  `-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${on ? "border-primary font-medium text-primary" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"}`;
const pill = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-transparent bg-primary-tint font-medium text-primary-tint-text" : "border-border-subtle text-zinc-600 hover:bg-surface-muted dark:text-zinc-400"}`;

/** Reviews tab (owner 2026-11-30): one tab per theme with sales; its customers split into Review taken / No review taken. */
export function ReviewsView() {
  const themes = useApi<{ themes: ThemeRow[] }>("/api/theme-reviews");
  const [themeId, setThemeId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"taken" | "none">("taken");
  const list = themes.data?.themes ?? [];
  const selected = themeId ?? list[0]?.id ?? null;
  const detail = useApi<Detail>(selected ? `/api/theme-reviews?themeId=${selected}` : null);

  if (themes.error) return <p className="text-sm text-status-fail-text">{themes.error}</p>;
  if (!themes.data) return <p className="text-sm text-zinc-500">Loading…</p>;
  if (list.length === 0) return <p className="text-sm text-zinc-500">No sales are imported yet (Themes &gt; Sales &gt; Import).</p>;

  const d = detail.data && detail.data.theme.id === selected ? detail.data : null;
  const taken = d ? d.rows.filter((r) => r.review) : [];
  const none = d ? d.rows.filter((r) => !r.review) : [];
  const shown = filter === "taken" ? taken : none;

  return (
    <div className="space-y-4">
      <nav aria-label="Theme" className="flex gap-1 overflow-x-auto border-b border-border-subtle">
        {list.map((t) => (
          <button key={t.id} type="button" onClick={() => setThemeId(t.id)} className={tab(t.id === selected)}>
            {t.name} <span className="text-xs text-zinc-400">{t.customers}</span>
          </button>
        ))}
      </nav>

      {detail.error && <p className="text-sm text-status-fail-text">{detail.error}</p>}
      {!d && !detail.error && <p className="text-sm text-zinc-500">Reading the Theme Store reviews…</p>}
      {d && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setFilter("taken")} className={pill(filter === "taken")}>
              Review taken ({taken.length})
            </button>
            <button type="button" onClick={() => setFilter("none")} className={pill(filter === "none")}>
              No review taken ({none.length})
            </button>
            <span className="text-xs text-zinc-500">
              {d.rows.length} customers, {d.totalReviews} reviews on the Theme Store
              {d.unmatched.length ? `, ${d.unmatched.length} not matched to a customer (listed below)` : ""}.
            </span>
          </div>
          {d.reviewError && <p className="text-sm text-status-warning-text">{d.reviewError}</p>}

          <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
            <table className="w-full text-sm">
              <thead className="bg-primary-tint text-left text-xs text-primary-tint-text">
                <tr>
                  <th className="px-4 py-2 font-medium">Store</th>
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium">Country</th>
                  <th className="px-4 py-2 font-medium">Bought</th>
                  {filter === "taken" && <th className="px-4 py-2 font-medium">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {shown.map((r) => (
                  <tr key={r.shopDomain} className="align-top">
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{r.shopName || r.shopDomain}</div>
                      <a
                        href={`https://${r.shopDomain}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-zinc-500 hover:text-primary hover:underline"
                      >
                        {r.shopDomain}
                      </a>
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                      {r.shopEmail ? (
                        <a href={`mailto:${r.shopEmail}`} className="hover:text-primary hover:underline">
                          {r.shopEmail}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{r.country || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                      {fmt(r.firstBought)}
                      {r.refunds > 0 && <div className="text-xs text-status-fail-text">refunded</div>}
                    </td>
                    {filter === "taken" && (
                      <td className="max-w-md px-4 py-2.5">
                        <div className="text-xs text-zinc-500">{fmt(r.review?.date ?? null)}</div>
                        <p className="line-clamp-3">{r.review?.text}</p>
                      </td>
                    )}
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-zinc-500">
                      No customers here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {d.unmatched.length > 0 && (
            <details className="rounded-lg border border-border-subtle bg-surface p-4 text-sm">
              <summary className="cursor-pointer font-medium">Reviews not matched to a customer ({d.unmatched.length})</summary>
              <p className="mt-2 text-xs text-zinc-500">
                The reviewing store&apos;s name matches no single shop name or domain in the sales sheets: a renamed store, a sale not imported, or a name
                several customers share.
              </p>
              <ul className="mt-2 divide-y divide-border-subtle">
                {d.unmatched.map((r, i) => (
                  <li key={i} className="py-2">
                    <span className="font-medium">{r.store}</span> <span className="text-xs text-zinc-500">{fmt(r.date)}</span>
                    {r.sharedBy && r.sharedBy > 1 ? (
                      <span className="ml-2 text-xs text-status-warning-text">
                        {r.sharedBy} customers share this store name, so it cannot be told which one wrote it
                      </span>
                    ) : null}
                    <p className="line-clamp-2 text-zinc-600 dark:text-zinc-400">{r.text}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
