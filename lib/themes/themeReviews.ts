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

export interface MatchSuggestion {
  shopDomain: string;
  shopName: string;
  /** Why this customer is suggested, in words for the team. */
  reason: string;
}

const FILLER = new Set(["store", "shop", "the", "llc", "inc", "co", "ltd", "official", "boutique", "online", "my", "and", "of", "company", "corp"]);
/** A name as words without the filler ("Solitta Jewels Store" -> "solittajewels"), for the looser comparisons. */
function looseKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\.myshopify\.com.*$/, "")
    .replace(/\.(com|in|co|uk|au|ca|de|nl|fr|store|shop|net|org|io)(\.[a-z]{2})?\/?$/, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !FILLER.has(t))
    .join("");
}

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const DAY_MS = 86_400_000;
/** A default store name several customers share is narrowed by date: the buyer must have bought no more than this many days before the review. */
export const SHARED_NAME_WINDOW_DAYS = 60;

/**
 * Suggestions for the reviews no exact name matched (owner 2026-12-02: only a paying customer can review). One entry per review, in order, `null`
 * when nobody fits. Never certain, so the team confirms each. A customer must have bought on or before the review date and is suggested for one
 * review only. Steps: (1) the same name without filler words ("Solitta Jewels Store" = "solitta jewels"), (2) one name inside the other or a close
 * spelling (5+ characters, about 85% alike), (3) a name several customers share, narrowed to the one buyer who bought before the review, or
 * within SHARED_NAME_WINDOW_DAYS of it.
 */
export function suggestMatches(
  customers: readonly Pick<Customer, "shopDomain" | "shopName" | "firstBought">[],
  unmatched: readonly { store: string; date: string | null; sharedBy?: number }[]
): (MatchSuggestion | null)[] {
  const used = new Set<string>();
  const fits = (c: Pick<Customer, "shopDomain" | "firstBought">, date: string | null) => !used.has(c.shopDomain) && (!date || c.firstBought <= date);
  const give = (c: Pick<Customer, "shopDomain" | "shopName">, reason: string): MatchSuggestion => {
    used.add(c.shopDomain);
    return { shopDomain: c.shopDomain, shopName: c.shopName || c.shopDomain, reason };
  };
  return unmatched.map((rev) => {
    const rk = looseKey(rev.store);
    if (rk.length >= 3) {
      const same = customers.filter((c) => fits(c, rev.date) && [looseKey(c.shopName), looseKey(c.shopDomain)].includes(rk));
      if (same.length === 1) return give(same[0], "same name apart from filler words");
      if (same.length === 0 && rk.length >= 5) {
        const close = customers.filter(
          (c) =>
            fits(c, rev.date) &&
            [looseKey(c.shopName), looseKey(c.shopDomain)].some(
              (k) => k.length >= 5 && (k.includes(rk) || rk.includes(k) || 1 - distance(k, rk) / Math.max(k.length, rk.length) >= 0.85)
            )
        );
        if (close.length === 1) return give(close[0], "one name inside the other, or a close spelling");
      }
    }
    if ((rev.sharedBy ?? 0) > 1 && rev.date) {
      const k = normStore(rev.store);
      const sharing = customers.filter((c) => fits(c, rev.date) && [normStore(c.shopName), normStore(c.shopDomain)].includes(k));
      const near = sharing.filter((c) => (Date.parse(rev.date!) - Date.parse(c.firstBought)) / DAY_MS <= SHARED_NAME_WINDOW_DAYS);
      if (sharing.length === 1) return give(sharing[0], "the only buyer with this shared name who bought before the review");
      if (near.length === 1) return give(near[0], `the only buyer with this shared name who bought within ${SHARED_NAME_WINDOW_DAYS} days before the review`);
    }
    return null;
  });
}
