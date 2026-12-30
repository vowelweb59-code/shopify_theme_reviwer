import { describe, expect, it } from "vitest";
import { sideByWrittenProfile } from "./split-by-profile";

const sides = [{ names: ["Hasan", "Hassan"] }, { names: ["Pranit"] }];
const side = (clientRaw: string | null, profile: string | null = null) => sideByWrittenProfile({ clientRaw, profile }, sides);

describe("sideByWrittenProfile", () => {
  it("reads the profile from the client line or the profile field", () => {
    expect(side("DM | Tyler Wisdom | Hasan")).toBe(0);
    expect(side("Tyler Wisdom - pranit")).toBe(1);
    expect(side("Tyler Wisdom", "Pranit")).toBe(1);
  });
  it("knows a profile's other spellings", () => {
    expect(side("Tyler Wisdom | Hassan")).toBe(0);
  });
  it("gives nothing when no profile, both profiles or only part of a word is written", () => {
    expect(side("Tyler Wisdom")).toBeNull();
    expect(side(null)).toBeNull();
    expect(side("Tyler Wisdom | Hasan / Pranit")).toBeNull();
    expect(side("Tyler Wisdom | Hasanabad")).toBeNull();
  });
});
