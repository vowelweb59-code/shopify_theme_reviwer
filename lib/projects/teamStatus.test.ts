import { describe, expect, it } from "vitest";
import { hasLeft, inOtherDepartment, isInShopifyTeam } from "./teamStatus";

describe("teamStatus", () => {
  it("treats a member with no department as Shopify", () => {
    expect(inOtherDepartment({})).toBe(false);
    expect(inOtherDepartment({ department: "Shopify" })).toBe(false);
    expect(inOtherDepartment({ department: "WordPress" })).toBe(true);
  });
  it("keeps someone through the day they leave and drops them the day after", () => {
    const m = { leftOn: new Date("2026-11-01T00:00:00Z") };
    expect(hasLeft(m, "2026-11-01")).toBe(false);
    expect(hasLeft(m, "2026-11-02")).toBe(true);
    expect(hasLeft({ leftOn: "2026-11-01" }, "2026-11-02")).toBe(true);
  });
  it("is out for an inactive member whatever the date", () => {
    expect(hasLeft({ inactive: true }, "2020-01-01")).toBe(true);
  });
  it("is in the Shopify team only when current and in the Shopify department", () => {
    expect(isInShopifyTeam({}, "2026-12-03")).toBe(true);
    expect(isInShopifyTeam({ department: "WordPress" }, "2026-12-03")).toBe(false);
    expect(isInShopifyTeam({ leftOn: "2026-11-01" }, "2026-12-03")).toBe(false);
    expect(isInShopifyTeam({ inactive: true }, "2026-12-03")).toBe(false);
  });
});
