import { describe, expect, it } from "vitest";
import { themeLifecycle, type LifecycleFacts } from "./lifecycle";
import { authorForTheme } from "./authors";

const facts = (over: Partial<LifecycleFacts>): LifecycleFacts => ({
  themeStoreLive: false,
  rejected: false,
  projectStatus: null,
  onDemoStore: false,
  ...over,
});

describe("themeLifecycle", () => {
  it("is live when on the Theme Store or not decided yet, whatever else is known", () => {
    expect(themeLifecycle(facts({ themeStoreLive: true, rejected: true })).lifecycle).toBe("live");
    expect(themeLifecycle(facts({ themeStoreLive: null })).lifecycle).toBe("live");
  });
  it("keeps a rejected theme rejected even if a demo store showed it", () => {
    expect(themeLifecycle(facts({ rejected: true, onDemoStore: true })).lifecycle).toBe("rejected");
  });
  it("is uploaded and under review once a demo store shows it", () => {
    expect(themeLifecycle(facts({ projectStatus: "under_development", onDemoStore: true }))).toEqual({
      lifecycle: "uploaded",
      stage: "review",
    });
    expect(themeLifecycle(facts({ projectStatus: "error_given" })).stage).toBe("review");
  });
  it("follows the project status when not seen anywhere", () => {
    expect(themeLifecycle(facts({ projectStatus: "theme_uploaded" }))).toEqual({ lifecycle: "uploaded", stage: "uploaded" });
    expect(themeLifecycle(facts({ projectStatus: "under_designing" }))).toEqual({ lifecycle: "development", stage: "designing" });
    expect(themeLifecycle(facts({ projectStatus: "design_completed" })).stage).toBe("designing");
    expect(themeLifecycle(facts({}))).toEqual({ lifecycle: "development", stage: null });
  });
});

describe("authorForTheme", () => {
  it("prefers the project's portal, then the name list", () => {
    expect(authorForTheme("Apollo", "SAMS")).toBe("SAMS");
    expect(authorForTheme("Gravity", null)).toBe("Themeshopy");
    expect(authorForTheme("Apollo")).toBe("Other");
  });
});
