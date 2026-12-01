import { describe, expect, it } from "vitest";
import { matchReviews, normStore, parseReviewsPage } from "./themeReviews";

const page = `
<article class="x"><header><span role="img"><svg></svg></span><div><h3 class="a">Solitta Jewels</h3><time datetime="2026-10-31">Oct 31, 2026</time></div></header>
<p class="b">Support is top-notch &amp; fast</p></article>
<article><header><div><h3>Mysavera.in</h3><time datetime="2026-04-17">Apr 17</time></div></header><p>Great theme</p></article>
<a href="/themes/adorn/presets/adorn/reviews?page=2" aria-label="View next page" class="c">`;

describe("parseReviewsPage", () => {
  it("reads the store, date and text of each review, and sees a next page", () => {
    const r = parseReviewsPage(page);
    expect(r.reviews).toEqual([
      { store: "Solitta Jewels", date: "2026-10-31", text: "Support is top-notch & fast" },
      { store: "Mysavera.in", date: "2026-04-17", text: "Great theme" },
    ]);
    expect(r.hasNext).toBe(true);
    expect(parseReviewsPage('<button aria-label="View next page" disabled>').hasNext).toBe(false);
  });
});

describe("matchReviews", () => {
  const c = (shopName: string, shopDomain: string) => ({ shopName, shopDomain, shopEmail: "", country: "", firstBought: "2026-01-01", sales: 1, refunds: 0 });
  it("matches by shop name or domain, and lists reviews that match no customer", () => {
    expect(normStore("mysavera.myshopify.com")).toBe("mysavera");
    expect(normStore("Mysavera.in")).toBe("mysavera");
    const { rows, unmatched } = matchReviews(
      [c("Solitta Jewels", "solitta.myshopify.com"), c("Other", "mysavera.myshopify.com"), c("Nobody", "nobody.myshopify.com")],
      parseReviewsPage(page).reviews.concat({ store: "Stranger", date: null, text: "" })
    );
    expect(rows.map((r) => r.review?.store ?? null)).toEqual(["Solitta Jewels", "Mysavera.in", null]);
    expect(unmatched.map((r) => r.store)).toEqual(["Stranger"]);
  });

  it("matches nobody when several customers share the reviewing store's name (Shopify's default My Store)", () => {
    const { rows, unmatched } = matchReviews(
      [c("My Store", "a1.myshopify.com"), c("My Store", "b2.myshopify.com")],
      [{ store: "My Store", date: null, text: "" }]
    );
    expect(rows.every((r) => r.review === null)).toBe(true);
    expect(unmatched[0].sharedBy).toBe(2);
  });
});
