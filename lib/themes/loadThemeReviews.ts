import { memo } from "@/lib/cache/memo";
import { connectToDatabase } from "@/lib/db/connect";
import { fetchPublicText } from "@/lib/net/fetchPublic";
import { Theme } from "@/models/theme";
import { SaleRecord } from "@/models/sale-record";
import { SalesStore } from "@/models/sales-store";
import { ReviewMailConnection } from "@/models/review-mail";
import { mailboxForTheme } from "./reviewMailboxes";
import { ReviewLinkDoc, ReviewRequestDoc } from "@/models/review-tracking";
import { fixMojibake } from "@/lib/sales/parseSalesFile";
import { matchReviews, parseReviewsPage, suggestMatches, type Customer, type StoreReview } from "./themeReviews";
import { reviewStats, stageOf, type ReviewRequest } from "./reviewTracker";

/** Identifies one Theme Store review: the reviewing store and the day (the page gives no review id). */
export const reviewKey = (r: Pick<StoreReview, "store" | "date">) => `${r.store}|${r.date ?? ""}`;

const MAX_PAGES = 60; // 10 reviews a page
const REVIEWS_TTL_MS = 12 * 60 * 60 * 1000; // reviews are read live from the Theme Store, kept for 12 hours

/** Every review of a theme on the public Theme Store (reviews are per theme, not per preset). */
export function themeStoreReviews(slug: string): Promise<StoreReview[]> {
  return memo(`theme-reviews:${slug}`, REVIEWS_TTL_MS, async () => {
    const all: StoreReview[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const html = await fetchPublicText(`https://themes.shopify.com/themes/${slug}/presets/${slug}/reviews?page=${page}`, { nullOn404: true });
      if (!html) break;
      const { reviews, hasNext } = parseReviewsPage(html);
      all.push(...reviews);
      if (!hasNext || reviews.length === 0) break;
    }
    return all;
  });
}

/** A closed store: Shopify says "store unavailable", or its preset was set by hand to Closed (owner 2026-12-02). */
const CLOSED_FILTER = { $or: [{ status: "unavailable" }, { manualPreset: /^(store )?closed$/i }] };

/** The themes that have sales, with how many customers (distinct stores) each has. */
export async function reviewThemes() {
  await connectToDatabase();
  const counts = await SaleRecord.aggregate<{ _id: unknown; stores: string[] }>([{ $group: { _id: "$themeId", stores: { $addToSet: "$shopDomain" } } }]);
  const themes = await Theme.find({ _id: { $in: counts.map((c) => c._id) } })
    .select("name themeStoreSlug")
    .lean<Array<{ _id: unknown; name: string; themeStoreSlug?: string | null }>>();
  const closedDocs = await SalesStore.find(CLOSED_FILTER).select("themeId shopDomain").lean<Array<{ themeId: unknown; shopDomain: string }>>();
  const closedBy = new Map<string, Set<string>>();
  for (const d of closedDocs) closedBy.set(String(d.themeId), (closedBy.get(String(d.themeId)) ?? new Set()).add(d.shopDomain));
  // Closed stores are not customers here (the same rule as the lists below; a closed store that wrote a review is not told apart in this count).
  const n = new Map(counts.map((c) => [String(c._id), c.stores.filter((d) => !closedBy.get(String(c._id))?.has(d)).length]));
  return themes
    .map((t) => ({ id: String(t._id), name: t.name, slug: t.themeStoreSlug ?? null, customers: n.get(String(t._id)) ?? 0 }))
    .sort((a, b) => b.customers - a.customers);
}

/** One theme's customers from the sales sheets, each with the Theme Store review its store wrote (if any), plus reviews no customer matched. */
export async function themeReviewRows(themeId: string) {
  await connectToDatabase();
  const theme = await Theme.findById(themeId).select("name themeStoreSlug").lean<{ name: string; themeStoreSlug?: string | null } | null>();
  if (!theme) return null;
  const sales = await SaleRecord.find({ themeId })
    .select("shopDomain shopName shopEmail country soldAt chargeType")
    .sort({ soldAt: 1 })
    .lean<Array<{ shopDomain: string; shopName?: string; shopEmail?: string; country?: string; soldAt: Date; chargeType: string }>>();
  const byStore = new Map<string, Customer>();
  for (const s of sales) {
    const c = byStore.get(s.shopDomain) ?? {
      shopDomain: s.shopDomain,
      shopName: "",
      shopEmail: "",
      country: "",
      firstBought: s.soldAt.toISOString().slice(0, 10),
      sales: 0,
      refunds: 0,
    };
    if (s.shopName) c.shopName = fixMojibake(s.shopName); // names stored before the import repaired its text encoding
    if (s.shopEmail) c.shopEmail = s.shopEmail;
    if (s.country) c.country = s.country;
    if (s.chargeType === "refund") c.refunds++;
    else c.sales++;
    byStore.set(s.shopDomain, c);
  }
  let reviews: StoreReview[] = [];
  let reviewError: string | null = null;
  if (theme.themeStoreSlug) {
    try {
      reviews = await themeStoreReviews(theme.themeStoreSlug);
    } catch (e) {
      reviewError = e instanceof Error ? e.message : "Could not read the Theme Store reviews.";
    }
  } else reviewError = "This theme has no Theme Store listing saved, so its reviews cannot be read.";
  const { rows, unmatched } = matchReviews([...byStore.values()], reviews);

  // Reviews the name match could not place, tied to a customer by hand (the "Link to a customer" action).
  const links = await ReviewLinkDoc.find({ themeId }).lean<Array<{ reviewKey: string; shopDomain: string }>>();
  const byDomain = new Map(rows.map((r) => [r.shopDomain, r]));
  const linked = new Set<string>();
  for (const l of links) {
    const row = byDomain.get(l.shopDomain);
    const review = unmatched.find((u) => reviewKey(u) === l.reviewKey);
    if (row && review && !row.review) {
      row.review = { store: review.store, date: review.date, text: review.text };
      linked.add(l.reviewKey);
    }
  }
  // Closed stores (owner 2026-12-02) are left out of the customer lists; one that already wrote a review stays so its review stays matched.
  const closedDocs = await SalesStore.find({ themeId, ...CLOSED_FILTER })
    .select("shopDomain")
    .lean<Array<{ shopDomain: string }>>();
  const closed = new Set(closedDocs.map((d) => d.shopDomain));
  const kept = rows.filter((r) => r.review || !closed.has(r.shopDomain));
  const open = unmatched.filter((u) => !linked.has(reviewKey(u)));
  const suggestions = suggestMatches(
    kept.filter((r) => !r.review),
    open
  );
  // A review dated before the theme's first imported sale cannot belong to a customer we have: the sales sheet is incomplete for that period.
  const firstImportedSale = rows.reduce((m, r) => (r.firstBought < m ? r.firstBought : m), "9999-99-99");
  const stillUnmatched = open.map((u, i) => ({
    ...u,
    key: reviewKey(u),
    suggestion: suggestions[i],
    beforeSales: !!u.date && u.date < firstImportedSale,
    firstImportedSale: rows.length ? firstImportedSale : null,
  }));

  // Review requests the team has sent, and where each customer stands.
  const now = new Date();
  const requestDocs = await ReviewRequestDoc.find({ themeId }).lean<Array<{ shopDomain: string; status: "asked" | "declined"; askedAt?: Date | null }>>();
  const requests: ReviewRequest[] = requestDocs.map((r) => ({
    shopDomain: r.shopDomain,
    status: r.status,
    askedAt: r.askedAt ? r.askedAt.toISOString() : null,
  }));
  const requestOf = new Map(requests.map((r) => [r.shopDomain, r]));
  const rowsOut = kept.map((r) => ({ ...r, stage: stageOf(r, requestOf.get(r.shopDomain), now), askedAt: requestOf.get(r.shopDomain)?.askedAt ?? null }));
  rowsOut.sort((a, b) => b.firstBought.localeCompare(a.firstBought));
  const stats = reviewStats(kept, stillUnmatched, requests, now);
  const url = theme.themeStoreSlug ? `https://themes.shopify.com/themes/${theme.themeStoreSlug}` : null;
  // The mailbox that sends this theme's review requests, and whether it is connected yet (null: the theme's mailbox is managed by someone else).
  const box = mailboxForTheme(theme.name);
  const conn = box ? await ReviewMailConnection.findOne({ key: box.key }).select("email status").lean<{ email: string; status: string } | null>() : null;
  const mailbox = box ? { key: box.key, label: box.label, address: box.address, connected: conn?.status === "active", email: conn?.email ?? null } : null;
  return { theme: { id: themeId, name: theme.name, url }, mailbox, rows: rowsOut, unmatched: stillUnmatched, stats, totalReviews: reviews.length, reviewError };
}
