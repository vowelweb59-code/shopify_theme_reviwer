import { describe, expect, it } from "vitest";
import { DROPPED, PASSWORD, UNKNOWN, allocatePreset } from "./allocate";

const OURS = ["Adorn", "Dynamic", "Soft", "Zeal"];

describe("allocatePreset", () => {
  it("keeps a preset of the theme itself", () => {
    expect(allocatePreset({ detectedPreset: "Precious" }, "Adorn", OURS)).toBe("Precious");
    expect(allocatePreset({ detectedPreset: "Adorn" }, "Adorn", OURS)).toBe("Adorn");
  });
  it("counts a store now on another of our themes under this theme's main preset", () => {
    expect(allocatePreset({ detectedPreset: "Soft" }, "Dynamic", OURS)).toBe("Dynamic");
    expect(allocatePreset({ manualPreset: "soft" }, "Dynamic", OURS)).toBe("Dynamic");
    expect(allocatePreset({ status: "dropped", liveSchemaName: "Soft" }, "Dynamic", OURS)).toBe("Dynamic");
    expect(allocatePreset({ status: "dropped", liveThemeName: "Soft" }, "Dynamic", OURS)).toBe("Dynamic");
  });
  it("counts a store that switched to a theme that is not ours as Dropped", () => {
    expect(allocatePreset({ status: "dropped", liveSchemaName: "Horizon", liveThemeName: "Horizon" }, "Dynamic", OURS)).toBe(DROPPED);
    expect(allocatePreset({ status: "dropped" }, "Dynamic", OURS)).toBe(DROPPED);
  });
  it("classifies a store behind a password page as Password protected", () => {
    expect(allocatePreset({ status: "password" }, "Dynamic", OURS)).toBe(PASSWORD);
    expect(allocatePreset({ status: "password", detectedPreset: "Ace" }, "Dynamic", OURS)).toBe("Ace");
  });
  it("leaves a closed or unreadable store unallocated", () => {
    expect(allocatePreset({ status: "unavailable" }, "Dynamic", OURS)).toBe(UNKNOWN);
    expect(allocatePreset({ status: "error" }, "Dynamic", OURS)).toBe(UNKNOWN);
    expect(allocatePreset(undefined, "Dynamic", OURS)).toBe(UNKNOWN);
  });
});

describe("unallocatedStores", () => {
  it("lists the unallocated stores with their status, sales and revenue", async () => {
    const { unallocatedStores } = await import("./allocate");
    const sale = (shopDomain: string, preset: string, amount = 290, chargeType = "sale") => ({ themeId: "t", shopDomain, chargeType, amount, preset });
    const list = unallocatedStores(
      [sale("a", "Unknown"), sale("a", "Unknown", -290, "refund"), sale("b", "Unknown"), sale("b", "Unknown"), sale("c", "Ace"), sale("d", "Unknown", 100)],
      (_t, shop) => ({ a: "password", b: "unavailable" })[shop]
    );
    expect(list.map((x) => [x.shopDomain, x.status, x.sales, x.gross])).toEqual([
      ["b", "unavailable", 2, 580],
      ["d", "pending", 1, 100],
      ["a", "password", 0, 0],
    ]);
  });
});
