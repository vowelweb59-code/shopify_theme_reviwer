import { describe, expect, it } from "vitest";
import { newThemeFromReport } from "./newThemes";

const themes = [
  { id: "1", name: "Zeal", presets: ["Transform"] },
  { id: "2", name: "Rare", presets: [] },
];
const read = (line: string) =>
  newThemeFromReport(
    line.split("|").map((p) => p.trim()),
    themes
  );

describe("newThemeFromReport", () => {
  it("adds a theme named with a category and one of our portals, however the portal is spaced", () => {
    expect(read("Summer | Clothing | Frescosolutions")).toEqual({ name: "Summer", portal: "Fresco Solutions" });
    expect(read("summer theme | Clothing | sams")).toEqual({ name: "Summer", portal: "SAMS" });
  });
  it("adds a theme whose line says theme development, with the portal if one is named", () => {
    expect(read("Furnora | Theme Development")).toEqual({ name: "Furnora", portal: null });
    expect(read("Furnora | Theme Design | SAMS")).toEqual({ name: "Furnora", portal: "SAMS" });
    expect(read("Zeal | Theme Development")).toBeNull();
  });
  it("leaves alone a line with neither a portal nor those words", () => {
    expect(read("Summer | Clothing")).toBeNull();
    expect(read("Summer | Clothing | Someone")).toBeNull();
  });
  it("never adds a theme that exists, or a slip of its name or of a preset", () => {
    expect(read("Zeal | Clothing | SAMS")).toBeNull();
    expect(read("Zael | Clothing | SAMS")).toBeNull();
    expect(read("Transfrom | Clothing | SAMS")).toBeNull();
    expect(read("Aspire | Beauty | SAMS")).toBeNull();
  });
  it("ignores lines that are not a theme's name", () => {
    expect(read("Summer Preset | Clothing | SAMS")).toBeNull();
    expect(read("Client Work | Misc | SAMS")).toBeNull();
    expect(read("Multiple themes | Misc | SAMS")).toBeNull();
  });
});
