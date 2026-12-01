import { describe, expect, it } from "vitest";
import { DROPPED, UNKNOWN, allocatePreset } from "./allocate";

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
  it("leaves a closed, password-protected or unreadable store unallocated", () => {
    expect(allocatePreset({ status: "unavailable" }, "Dynamic", OURS)).toBe(UNKNOWN);
    expect(allocatePreset({ status: "password" }, "Dynamic", OURS)).toBe(UNKNOWN);
    expect(allocatePreset({ status: "error" }, "Dynamic", OURS)).toBe(UNKNOWN);
    expect(allocatePreset(undefined, "Dynamic", OURS)).toBe(UNKNOWN);
  });
});
