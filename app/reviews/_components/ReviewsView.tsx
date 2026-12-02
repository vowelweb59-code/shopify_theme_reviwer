"use client";

import { useState } from "react";
import { useApi } from "@/app/analytics/_components/useApi";
import { ASK_AFTER_DAYS, REMIND_AFTER_DAYS, needsReply, requestMail, type ReviewStats, type Stage } from "@/lib/themes/reviewTracker";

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
  stage: Stage;
  askedAt: string | null;
};
type Suggestion = { shopDomain: string; shopName: string; reason: string };
type Unmatched = Review & { key: string; suggestion: Suggestion | null; beforeSales: boolean; firstImportedSale: string | null };
type Detail = {
  theme: { id: string; name: string; url: string | null };
  rows: Row[];
  unmatched: Unmatched[];
  stats: ReviewStats;
  totalReviews: number;
  reviewError: string | null;
};
type Queue = "ready" | "remind" | "asked" | "reviewed" | "reply" | "unmatched" | "other";

const fmt = (d: string | null) =>
  d ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
const tab = (on: boolean) =>
  `-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${on ? "border-primary font-medium text-primary" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"}`;
const pill = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-transparent bg-primary-tint font-medium text-primary-tint-text" : "border-border-subtle text-zinc-600 hover:bg-surface-muted dark:text-zinc-400"}`;
const btn =
  "rounded-full border border-border-subtle px-2.5 py-1 text-xs text-zinc-700 hover:border-border-strong hover:text-zinc-950 disabled:opacity-50 dark:text-zinc-300";
const btnPrimary = "rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50";

const OTHER_NOTE: Record<string, string> = {
  too_new: `Bought less than ${ASK_AFTER_DAYS} days ago`,
  no_email: "No email in the sales sheet",
  declined: "Marked: do not ask",
  refunded: "Refunded",
};

/**
 * Reviews (owner 2026-11-30, reworked 2026-12-01 into a tracker "like Judge.me, with the resources we have"): per theme, how many buyers
 * left a Theme Store review, who to ask next (with a ready-written e-mail), who was asked and is due a reminder, the reviews that need a
 * reply, and the reviews the name match could not place (link them to a customer by hand). The app sends no e-mail: the team sends it.
 */
export function ReviewsView() {
  const themes = useApi<{ themes: ThemeRow[] }>("/api/theme-reviews");
  const [themeId, setThemeId] = useState<string | null>(null);
  const [queue, setQueue] = useState<Queue>("ready");
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const list = themes.data?.themes ?? [];
  const selected = themeId ?? list[0]?.id ?? null;
  const detail = useApi<Detail>(selected ? `/api/theme-reviews?themeId=${selected}` : null);

  if (themes.error) return <p className="text-sm text-status-fail-text">{themes.error}</p>;
  if (!themes.data) return <p className="text-sm text-zinc-500">Loading…</p>;
  if (list.length === 0) return <p className="text-sm text-zinc-500">No sales are imported yet (Themes &gt; Sales &gt; Import).</p>;

  const d = detail.data && detail.data.theme.id === selected ? detail.data : null;

  async function act(url: string, body: Record<string, unknown>, key: string) {
    setBusy(key);
    await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(null);
    detail.reload();
  }
  const request = (shopDomain: string, action: "asked" | "declined" | "clear") =>
    act("/api/theme-reviews/requests", { themeId: selected, shopDomain, action }, `${shopDomain}:${action}`);

  const rowsOf = (...stages: Stage[]) => (d ? d.rows.filter((r) => stages.includes(r.stage)) : []);
  const ready = rowsOf("ready");
  const remind = rowsOf("remind");
  const asked = rowsOf("asked");
  const reviewed = rowsOf("reviewed");
  const other = rowsOf("too_new", "no_email", "declined", "refunded");
  const replies = d
    ? [
        ...d.rows.filter((r) => r.review && needsReply(r.review.text)).map((r) => ({ who: r.shopName || r.shopDomain, review: r.review! })),
        ...d.unmatched.filter((u) => needsReply(u.text)).map((u) => ({ who: u.store, review: u })),
      ].sort((a, b) => (b.review.date ?? "").localeCompare(a.review.date ?? ""))
    : [];
  const counts: Record<Queue, number> = {
    ready: ready.length,
    remind: remind.length,
    asked: asked.length,
    reviewed: reviewed.length,
    reply: replies.length,
    unmatched: d?.unmatched.length ?? 0,
    other: other.length,
  };
  const QUEUES: { id: Queue; label: string }[] = [
    { id: "ready", label: "Ready to ask" },
    { id: "remind", label: "Reminder due" },
    { id: "asked", label: "Asked, waiting" },
    { id: "reviewed", label: "Reviewed" },
    { id: "reply", label: "Needs a reply" },
    { id: "unmatched", label: "Unmatched reviews" },
    { id: "other", label: "Not askable" },
  ];

  const mailLink = (r: Row) => {
    const m = requestMail(d!.theme.name, r.shopName || r.shopDomain, d!.theme.url);
    return `mailto:${r.shopEmail}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
  };
  const copyEmails = async (rows: Row[]) => {
    await navigator.clipboard.writeText(rows.map((r) => r.shopEmail).join("\n")).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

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
          {d.reviewError && <p className="text-sm text-status-warning-text">{d.reviewError}</p>}
          <Summary stats={d.stats} />
          <MonthBars months={d.stats.perMonth} />

          <div className="flex flex-wrap items-center gap-2">
            {QUEUES.map((q) => (
              <button key={q.id} type="button" onClick={() => setQueue(q.id)} className={pill(queue === q.id)}>
                {q.label} ({counts[q.id]})
              </button>
            ))}
          </div>

          {(queue === "ready" || queue === "remind") && (
            <Section
              note={
                queue === "ready"
                  ? `Buyers who bought ${ASK_AFTER_DAYS}+ days ago, have an email, and have not reviewed. "Send request" opens your mail app with the message written; the app then notes the request.`
                  : `Asked ${REMIND_AFTER_DAYS}+ days ago with no review yet. Send one reminder, then leave them be.`
              }
              action={
                (queue === "ready" ? ready : remind).length > 0 && (
                  <button type="button" className={btn} onClick={() => copyEmails(queue === "ready" ? ready : remind)}>
                    {copied ? "Copied" : "Copy all emails"}
                  </button>
                )
              }
            >
              <CustomerTable
                rows={queue === "ready" ? ready : remind}
                empty={queue === "ready" ? "Nobody is waiting to be asked." : "No reminders are due."}
                showAsked={queue === "remind"}
                actions={(r) => (
                  <>
                    <a href={mailLink(r)} onClick={() => request(r.shopDomain, "asked")} className={btnPrimary}>
                      {queue === "ready" ? "Send request" : "Send reminder"}
                    </a>
                    <button type="button" className={btn} disabled={busy === `${r.shopDomain}:asked`} onClick={() => request(r.shopDomain, "asked")}>
                      Mark asked
                    </button>
                    <button type="button" className={btn} disabled={busy === `${r.shopDomain}:declined`} onClick={() => request(r.shopDomain, "declined")}>
                      Don&apos;t ask
                    </button>
                  </>
                )}
              />
            </Section>
          )}

          {queue === "asked" && (
            <Section note={`Asked less than ${REMIND_AFTER_DAYS} days ago. They move to "Reminder due" after that.`}>
              <CustomerTable
                rows={asked}
                empty="Nobody is waiting on a reply."
                showAsked
                actions={(r) => (
                  <button type="button" className={btn} onClick={() => request(r.shopDomain, "clear")}>
                    Undo
                  </button>
                )}
              />
            </Section>
          )}

          {queue === "reviewed" && (
            <Section note="Buyers whose store name matches a Theme Store review.">
              <CustomerTable rows={reviewed} empty="No buyer has been matched to a review yet." showReview actions={() => null} />
            </Section>
          )}

          {queue === "other" && (
            <Section note="Why these buyers are not in the ask queue.">
              <CustomerTable
                rows={other}
                empty="None."
                showReason
                actions={(r) =>
                  r.stage === "declined" ? (
                    <button type="button" className={btn} onClick={() => request(r.shopDomain, "clear")}>
                      Ask after all
                    </button>
                  ) : null
                }
              />
            </Section>
          )}

          {queue === "reply" && (
            <Section note="Reviews that mention a bug, a problem or a complaint. Reply on the Theme Store (and fix it): an answered complaint reads well to the next buyer.">
              {replies.length === 0 && <p className="px-4 py-6 text-center text-sm text-zinc-500">No review needs a reply.</p>}
              <ul className="divide-y divide-border-subtle">
                {replies.map((x, i) => (
                  <li key={i} className="px-4 py-3 text-sm">
                    <span className="font-medium">{x.who}</span> <span className="text-xs text-zinc-500">{fmt(x.review.date)}</span>
                    <p className="text-zinc-700 dark:text-zinc-300">{x.review.text}</p>
                  </li>
                ))}
              </ul>
              {d.theme.url && replies.length > 0 && (
                <p className="px-4 pb-3 text-xs">
                  <a href={`${d.theme.url}/reviews`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    Open the {d.theme.name} reviews on the Theme Store
                  </a>
                </p>
              )}
            </Section>
          )}

          {queue === "unmatched" && (
            <Section note="The reviewing store's name matches no single shop name or domain in the sales sheets: a renamed store, a sale not imported, or a name several customers share. Link one to a customer if you know who wrote it.">
              {d.unmatched.length === 0 && <p className="px-4 py-6 text-center text-sm text-zinc-500">Every review is matched.</p>}
              <ul className="divide-y divide-border-subtle">
                {d.unmatched.map((u) => (
                  <li key={u.key} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{u.store}</span>
                      <span className="text-xs text-zinc-500">{fmt(u.date)}</span>
                      {u.sharedBy && u.sharedBy > 1 ? (
                        <span className="text-xs text-status-warning-text">{u.sharedBy} customers share this store name</span>
                      ) : null}
                      <select
                        aria-label={`Link ${u.store} to a customer`}
                        defaultValue=""
                        disabled={busy === u.key}
                        onChange={(e) =>
                          e.target.value && act("/api/theme-reviews/links", { themeId: selected, reviewKey: u.key, shopDomain: e.target.value }, u.key)
                        }
                        className="ml-auto max-w-[16rem] rounded-lg border border-border-strong bg-surface px-2 py-1 text-xs"
                      >
                        <option value="">Link to a customer…</option>
                        {d.rows
                          .filter((r) => !r.review)
                          .map((r) => (
                            <option key={r.shopDomain} value={r.shopDomain}>
                              {(r.shopName || r.shopDomain) + (r.shopEmail ? ` · ${r.shopEmail}` : "")}
                            </option>
                          ))}
                      </select>
                    </div>
                    {u.suggestion && (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                        <span>
                          Suggested: <span className="font-medium text-zinc-900 dark:text-zinc-100">{u.suggestion.shopName}</span> ({u.suggestion.reason})
                        </span>
                        <button
                          type="button"
                          disabled={busy === u.key}
                          onClick={() => act("/api/theme-reviews/links", { themeId: selected, reviewKey: u.key, shopDomain: u.suggestion!.shopDomain }, u.key)}
                          className="rounded-md border border-border-strong px-2 py-0.5 font-medium hover:bg-surface-muted"
                        >
                          Confirm
                        </button>
                      </p>
                    )}
                    {!u.suggestion && u.beforeSales && (
                      <p className="mt-1 text-xs text-status-warning-text">
                        Dated before our first imported sale ({fmt(u.firstImportedSale)}): the sales sheet is probably incomplete for this period.
                      </p>
                    )}
                    <p className="line-clamp-2 text-zinc-600 dark:text-zinc-400">{u.text}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function Card({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-border-subtle bg-surface px-4 py-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{value}</div>
      {sub && <div className="text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}

function Summary({ stats }: { stats: ReviewStats }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <Card label="Customers" value={String(stats.customers)} sub={`${stats.stages.refunded} refunded`} />
      <Card label="Reviews on the Theme Store" value={String(stats.reviews)} sub={`${stats.matched} matched to a buyer, ${stats.unmatched} not`} />
      <Card label="Review rate" value={stats.rate === null ? "—" : `${stats.rate}%`} sub="buyers who reviewed, of those who could be asked" />
      <Card label="Waiting to be asked" value={String(stats.stages.ready + stats.stages.remind)} sub={`${stats.stages.asked} asked, waiting for a reply`} />
      <Card
        label="Last 30 days"
        value={String(stats.last30)}
        sub={stats.needReply ? `${stats.needReply} review${stats.needReply === 1 ? "" : "s"} need a reply` : "new reviews"}
      />
    </div>
  );
}

/** Reviews per month, the last 12 months. */
function MonthBars({ months }: { months: { month: string; count: number }[] }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <div className="rounded-lg border border-border-subtle bg-surface px-4 py-3">
      <div className="mb-2 text-xs text-zinc-500">Reviews per month</div>
      <div className="flex h-20 items-end gap-1.5">
        {months.map((m) => (
          <div key={m.month} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${m.month}: ${m.count} review${m.count === 1 ? "" : "s"}`}>
            <span className="text-[10px] tabular-nums text-zinc-500">{m.count || ""}</span>
            <div className="w-full rounded-t bg-primary/70" style={{ height: `${Math.max(m.count ? 4 : 1, (m.count / max) * 48)}px` }} />
            <span className="text-[10px] text-zinc-400">{m.month.slice(5)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Section({ note, action, children }: { note: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border-subtle bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2">
        <p className="max-w-3xl text-xs text-zinc-500">{note}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

function CustomerTable({
  rows,
  empty,
  actions,
  showAsked,
  showReview,
  showReason,
}: {
  rows: Row[];
  empty: string;
  actions: (r: Row) => React.ReactNode;
  showAsked?: boolean;
  showReview?: boolean;
  showReason?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-primary-tint text-left text-xs text-primary-tint-text">
          <tr>
            <th className="px-4 py-2 font-medium">Store</th>
            <th className="px-4 py-2 font-medium">Email</th>
            <th className="px-4 py-2 font-medium">Country</th>
            <th className="px-4 py-2 font-medium">Bought</th>
            {showAsked && <th className="px-4 py-2 font-medium">Asked</th>}
            {showReason && <th className="px-4 py-2 font-medium">Why</th>}
            {showReview && <th className="px-4 py-2 font-medium">Review</th>}
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((r) => (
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
              <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{r.shopEmail || "—"}</td>
              <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{r.country || "—"}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{fmt(r.firstBought)}</td>
              {showAsked && <td className="whitespace-nowrap px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{fmt(r.askedAt)}</td>}
              {showReason && <td className="px-4 py-2.5 text-xs text-zinc-500">{OTHER_NOTE[r.stage] ?? ""}</td>}
              {showReview && (
                <td className="max-w-md px-4 py-2.5">
                  <div className="text-xs text-zinc-500">{fmt(r.review?.date ?? null)}</div>
                  <p className="line-clamp-3">{r.review?.text}</p>
                </td>
              )}
              <td className="px-4 py-2.5">
                <div className="flex flex-wrap justify-end gap-1.5">{actions(r)}</div>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-6 text-center text-zinc-500">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
