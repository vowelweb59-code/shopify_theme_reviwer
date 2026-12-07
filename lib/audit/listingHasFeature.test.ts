import { describe, expect, it } from "vitest";
import { AVAILABLE_FEATURES, listingHasFeature } from "./availableFeatures";

const byId = (id: string) => AVAILABLE_FEATURES.find((f) => f.id === id)!;

describe("listingHasFeature", () => {
  it("matches a catalog label that carries a note the Theme Store listing leaves out", () => {
    expect(listingHasFeature(byId("quantity-pricing"), new Set(["quantity pricing"]))).toBe(true);
  });
  it("still matches plain labels and says no without a listing", () => {
    expect(listingHasFeature(byId("gift-wrapping"), new Set(["gift wrapping"]))).toBe(true);
    expect(listingHasFeature(byId("gift-wrapping"), new Set(["lookbooks"]))).toBe(false);
    expect(listingHasFeature(byId("gift-wrapping"), undefined)).toBe(false);
  });
});
