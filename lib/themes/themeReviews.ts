// Theme Store reviews of our themes, matched to the stores that bought them (owner 2026-11-30: "Inside Themes a Reviews tab, one tab per theme,
// every customer from the sales data, filtered Review taken / No review taken"). The public reviews page names the reviewing STORE (its shop
// name) and the date; the sales sheet has each buyer's shop name and domain. Pure: parsing and matching only.

export interface StoreReview {
  store: string;
  /** YYYY-MM-DD */
  date: string | null;
  text: string;
}

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

/** The reviews on one page of themes.shopify.com/themes/<slug>/presets/<slug>/reviews (10 a page), and whether a next page exists. */
export function parseReviewsPage(html: string): { reviews: StoreReview[]; hasNext: boolean } {
  const reviews: StoreReview[] = [];
  for (const m of html.matchAll(/<article\b[\s\S]*?<\/article>/g)) {
    const a = m[0];
    const store = a.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1];
    if (!store) continue;
    const date = a.match(/<time\b[^>]*datetime="(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const text = a.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "";
    reviews.push({ store: decode(store), date, text: decode(text) });
  }
  return { reviews, hasNext: /<a\s[^>]*aria-label="View next page"/.test(html) };
}

/** A shop name or domain reduced for comparison: lower case, letters and digits only, no ".myshopify.com" / "www." / top-level domain. */
export function normStore(s: string): string {
  return s
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\.myshopify\.com.*$/, "")
    .replace(/\.(com|in|co|uk|au|ca|de|nl|fr|store|shop|net|org|io)(\.[a-z]{2})?\/?$/, "")
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

export interface Customer {
  shopDomain: string;
  shopName: string;
  /** The buyer's email from the sales sheet (latest non-empty), "" when the sheet had none. */
  shopEmail: string;
  country: string;
  firstBought: string;
  sales: number;
  refunds: number;
}

/**
 * Each customer's review: the Theme Store review whose store name equals the customer's shop name or domain (compared by `normStore`, 3+
 * characters). A name that several customers share (Shopify's default "My Store") cannot say who wrote the review, so it matches nobody and the
 * review is listed as unmatched with the number of customers sharing the name.
 */
export function matchReviews(customers: readonly Customer[], reviews: readonly StoreReview[]) {
  const keysOf = (c: Customer) => [...new Set([normStore(c.shopName), normStore(c.shopDomain)].filter((k) => k.length >= 3))];
  const owners = new Map<string, number>();
  for (const c of customers) for (const k of keysOf(c)) owners.set(k, (owners.get(k) ?? 0) + 1);

  const byKey = new Map<string, StoreReview>();
  for (const r of reviews) {
    const k = normStore(r.store);
    if (k.length >= 3 && !byKey.has(k)) byKey.set(k, r);
  }
  const used = new Set<StoreReview>();
  const rows = customers.map((c) => {
    const review = keysOf(c)
      .filter((k) => owners.get(k) === 1)
      .map((k) => byKey.get(k))
      .find((r): r is StoreReview => !!r && !used.has(r));
    if (review) used.add(review);
    return { ...c, review: review ?? null };
  });
  const unmatched = reviews.filter((r) => !used.has(r)).map((r) => ({ ...r, sharedBy: owners.get(normStore(r.store)) ?? 0 }));
  return { rows, unmatched };
}
