// Review tracker rules (owner 2026-12-01: "a system like Judge.me with the available resources"): what to ask, who was asked, what came back,
// what needs a reply. Pure: the page and the API feed it the customers (with the review their store wrote), the Theme Store reviews no
// customer matched, and the requests the team has sent. The numbers below are my choices, change on request.

/** A customer is first asked this many days after buying (time to install and use the theme). */
export const ASK_AFTER_DAYS = 14;
/** An asked customer who has not reviewed is shown as due for a reminder after this many days. */
export const REMIND_AFTER_DAYS = 7;

export type TrackedReview = { store: string; date: string | null; text: string };
export type TrackedCustomer = {
  shopDomain: string;
  shopName: string;
  shopEmail: string;
  firstBought: string;
  refunds: number;
  sales: number;
  review: TrackedReview | null;
};
export type ReviewRequest = { shopDomain: string; status: "asked" | "declined"; askedAt: string | null };

export type Stage = "reviewed" | "declined" | "refunded" | "no_email" | "too_new" | "ready" | "asked" | "remind";

const DAY = 86_400_000;
const daysBetween = (fromIso: string, now: Date) => Math.floor((now.getTime() - new Date(`${fromIso.slice(0, 10)}T00:00:00Z`).getTime()) / DAY);

/** Where one customer stands. A review always wins; a refunded buyer is never asked; then the request history; then the purchase age. */
export function stageOf(c: TrackedCustomer, request: ReviewRequest | undefined, now: Date): Stage {
  if (c.review) return "reviewed";
  if (c.sales === 0 || c.refunds >= c.sales) return "refunded";
  if (request?.status === "declined") return "declined";
  if (request?.status === "asked") return request.askedAt && daysBetween(request.askedAt, now) >= REMIND_AFTER_DAYS ? "remind" : "asked";
  if (!c.shopEmail) return "no_email";
  if (daysBetween(c.firstBought, now) < ASK_AFTER_DAYS) return "too_new";
  return "ready";
}

/** Words that make a review worth a look and a reply (a bug report, a complaint), whatever the rest says. */
const NEGATIVE =
  /\b(bug|bugs|buggy|broken|doesn'?t work|does not work|not working|unfinished|issue|issues|problem|problems|slow|laggy|crash|crashes|refund|disappoint\w*|poor|terrible|awful|worst|waste|missing|error|errors|can'?t|cannot|useless|not recommend\w*|misleading)\b/i;
export function needsReply(text: string): boolean {
  return NEGATIVE.test(text);
}

export type ReviewStats = {
  customers: number;
  /** Reviews on the Theme Store: those matched to a customer plus those that matched nobody. */
  reviews: number;
  matched: number;
  unmatched: number;
  /** Customers who reviewed, as a share of customers that could be asked (not refunded). 0-100, one decimal. */
  rate: number | null;
  stages: Record<Stage, number>;
  /** Reviews posted in the last 30 days (matched or not). */
  last30: number;
  needReply: number;
  /** Reviews per month, oldest first, the last 12 months ending with the current one: [{ month: "2026-11", count }]. */
  perMonth: { month: string; count: number }[];
};

export function reviewStats(
  customers: readonly TrackedCustomer[],
  unmatched: readonly TrackedReview[],
  requests: readonly ReviewRequest[],
  now: Date
): ReviewStats {
  const req = new Map(requests.map((r) => [r.shopDomain, r]));
  const stages: Record<Stage, number> = { reviewed: 0, declined: 0, refunded: 0, no_email: 0, too_new: 0, ready: 0, asked: 0, remind: 0 };
  for (const c of customers) stages[stageOf(c, req.get(c.shopDomain), now)]++;
  const all = [...customers.flatMap((c) => (c.review ? [c.review] : [])), ...unmatched];
  const askable = customers.length - stages.refunded;
  const cutoff = new Date(now.getTime() - 30 * DAY).toISOString().slice(0, 10);

  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  const counts = new Map(months.map((m) => [m, 0]));
  for (const r of all) {
    const m = r.date?.slice(0, 7);
    if (m && counts.has(m)) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return {
    customers: customers.length,
    reviews: all.length,
    matched: stages.reviewed,
    unmatched: unmatched.length,
    rate: askable > 0 ? Math.round((stages.reviewed / askable) * 1000) / 10 : null,
    stages,
    last30: all.filter((r) => r.date && r.date >= cutoff).length,
    needReply: all.filter((r) => needsReply(r.text)).length,
    perMonth: months.map((month) => ({ month, count: counts.get(month) ?? 0 })),
  };
}

/** The request e-mail for one customer, as a ready mailto link (the app sends no mail itself: the team sends it from its own mailbox). */
export function requestMail(themeName: string, storeName: string, themeUrl: string | null) {
  const subject = `How is ${themeName} working for ${storeName}?`;
  const body = [
    `Hi ${storeName} team,`,
    "",
    `Thank you for choosing the ${themeName} theme. We hope your store is going well.`,
    "",
    `If ${themeName} has been useful, would you take a minute to leave a short review on the Shopify Theme Store? It helps other merchants a lot${themeUrl ? `:\n${themeUrl}` : "."}`,
    "",
    "If anything is not working the way you expect, just reply to this email and we will help.",
    "",
    "Thank you,",
    `The ${themeName} team`,
  ].join("\n");
  return { subject, body };
}
