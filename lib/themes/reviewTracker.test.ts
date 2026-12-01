import { describe, expect, it } from "vitest";
import { needsReply, requestMail, reviewStats, stageOf, type TrackedCustomer } from "./reviewTracker";

const NOW = new Date("2026-12-01T00:00:00Z");
const cust = (over: Partial<TrackedCustomer> = {}): TrackedCustomer => ({
  shopDomain: "a.myshopify.com",
  shopName: "A",
  shopEmail: "a@x.com",
  firstBought: "2026-10-01",
  refunds: 0,
  sales: 1,
  review: null,
  ...over,
});

describe("stageOf", () => {
  it("puts a review first, then refunds, then the request history", () => {
    expect(stageOf(cust({ review: { store: "A", date: null, text: "" } }), undefined, NOW)).toBe("reviewed");
    expect(stageOf(cust({ refunds: 1 }), undefined, NOW)).toBe("refunded");
    expect(stageOf(cust(), { shopDomain: "a.myshopify.com", status: "declined", askedAt: null }, NOW)).toBe("declined");
    expect(stageOf(cust(), { shopDomain: "a.myshopify.com", status: "asked", askedAt: "2026-11-28" }, NOW)).toBe("asked");
    expect(stageOf(cust(), { shopDomain: "a.myshopify.com", status: "asked", askedAt: "2026-11-20" }, NOW)).toBe("remind");
  });
  it("waits 14 days after buying and needs an email", () => {
    expect(stageOf(cust({ firstBought: "2026-11-25" }), undefined, NOW)).toBe("too_new");
    expect(stageOf(cust({ shopEmail: "" }), undefined, NOW)).toBe("no_email");
    expect(stageOf(cust(), undefined, NOW)).toBe("ready");
  });
});

describe("needsReply", () => {
  it("flags complaints and bug reports only", () => {
    expect(needsReply("Lots of bugs and unfinished features. Add to Cart doesn't work properly.")).toBe(true);
    expect(needsReply("Clean design, easy to customize.")).toBe(false);
  });
});

describe("reviewStats", () => {
  it("counts matched and unmatched reviews, the review rate and the last 12 months", () => {
    const customers = [
      cust({ shopDomain: "1", review: { store: "A", date: "2026-11-20", text: "Great" } }),
      cust({ shopDomain: "2" }),
      cust({ shopDomain: "3", refunds: 1 }),
    ];
    const s = reviewStats(customers, [{ store: "Z", date: "2026-05-02", text: "It has a bug" }], [], NOW);
    expect(s.customers).toBe(3);
    expect(s.reviews).toBe(2);
    expect(s.matched).toBe(1);
    expect(s.rate).toBe(50); // 1 of the 2 customers that could be asked
    expect(s.last30).toBe(1);
    expect(s.needReply).toBe(1);
    expect(s.perMonth).toHaveLength(12);
    expect(s.perMonth.at(-1)).toEqual({ month: "2026-12", count: 0 });
    expect(s.perMonth.find((m) => m.month === "2026-11")?.count).toBe(1);
    expect(s.perMonth.find((m) => m.month === "2026-05")?.count).toBe(1);
  });
});

describe("requestMail", () => {
  it("names the theme and the store, and links the listing", () => {
    const m = requestMail("Adorn", "Solitta", "https://themes.shopify.com/themes/adorn");
    expect(m.subject).toContain("Adorn");
    expect(m.body).toContain("https://themes.shopify.com/themes/adorn");
    expect(m.body).toContain("Solitta");
  });
});
