import { memo } from "@/lib/cache/memo";
import { connectToDatabase } from "@/lib/db/connect";
import { fetchPublicText } from "@/lib/net/fetchPublic";
import { Theme } from "@/models/theme";
import { SaleRecord } from "@/models/sale-record";
import { matchReviews, parseReviewsPage, type Customer, type StoreReview } from "./themeReviews";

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

/** The themes that have sales, with how many customers (distinct stores) each has. */
export async function reviewThemes() {
  await connectToDatabase();
  const counts = await SaleRecord.aggregate<{ _id: unknown; stores: string[] }>([{ $group: { _id: "$themeId", stores: { $addToSet: "$shopDomain" } } }]);
  const themes = await Theme.find({ _id: { $in: counts.map((c) => c._id) } })
    .select("name themeStoreSlug")
    .lean<Array<{ _id: unknown; name: string; themeStoreSlug?: string | null }>>();
  const n = new Map(counts.map((c) => [String(c._id), c.stores.length]));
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
    if (s.shopName) c.shopName = s.shopName;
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
  rows.sort((a, b) => b.firstBought.localeCompare(a.firstBought));
  return { theme: { id: themeId, name: theme.name }, rows, unmatched, totalReviews: reviews.length, reviewError };
}
