import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatReport, Project, TeamMember, Theme, TimeEntry, resetModels } from "@/test/fakeModels";
import { importReports, reprocessFlaggedReports } from "./importReports";

vi.mock("@/models/chat-report", () => import("@/test/fakeModels"));
vi.mock("@/models/demo-store-theme-record", () => import("@/test/fakeModels"));
vi.mock("@/models/project", () => import("@/test/fakeModels"));
vi.mock("@/models/team-member", () => import("@/test/fakeModels"));
vi.mock("@/models/theme", () => import("@/test/fakeModels"));
vi.mock("@/models/time-entry", () => import("@/test/fakeModels"));

const POSTED = new Date("2026-12-29T13:02:00.000Z");
const text = (theme: string, memo: string) => `Date:- (29-12-2026)\nTheme Name:- ${theme}\nMemo:- ${memo}\nTimer:- 08:00 hrs`;
const stored = (memberId: unknown, rawText: string, state: Record<string, unknown>) =>
  ChatReport.create({
    key: rawText,
    sender: "Dev One",
    memberId,
    date: new Date("2026-12-29T00:00:00.000Z"),
    postedAt: POSTED,
    themeId: null,
    kind: null,
    projectId: null,
    minutes: 480,
    rawText,
    ...state,
  });

describe("flagged reports are re-checked at every import", () => {
  let dev: Record<string, unknown>;

  beforeEach(async () => {
    resetModels();
    const summer = await Theme.create({ name: "Summer", themeStoreLive: false });
    await Project.create({ name: "Summer", themeId: summer._id, type: "theme_development", status: "under_designing" });
    dev = await TeamMember.create({ name: "Dev One", designation: "Shopify Developer", updatesAndPresetsOnly: true });
  });

  it("counts one that an older rule held back, and moves its theme to Under Development (owner 2026-12-30: Summer)", async () => {
    await stored(dev._id, text("Summer | Clothing | Frescosolutions", "Theme Development - Worked on the footer section."), {
      status: "needs_review",
      reason: "This person only does preset or update work.",
    });
    await importReports([]); // a sync with nothing new in Chat
    expect(ChatReport.rows[0]).toMatchObject({ status: "ok", kind: "theme", reason: null, minutes: 480, postedAt: POSTED });
    expect(Project.rows[0]).toMatchObject({ status: "under_development", members: [{ memberId: dev._id }] });
  });

  it("does not write one again while it comes out the same", async () => {
    await stored(dev._id, text("Nowhere | Clothing", "Worked on the header."), { status: "needs_review", reason: "Older wording." });
    await importReports([]);
    expect(ChatReport.rows[0].status).toBe("needs_review");
    expect(ChatReport.rows[0].reason).not.toBe("Older wording.");
    const updates = ChatReport.updates;
    await importReports([]);
    expect(ChatReport.updates).toBe(updates);
  });

  it("leaves preset work that isn't logged as hours to the button", async () => {
    const zeal = await Theme.create({ name: "Zeal", themeStoreLive: true, themeStorePresets: [{ name: "Coast" }] });
    await Project.create({ name: "Zeal Update", themeId: zeal._id, type: "theme_update" });
    await stored(dev._id, text("Zeal | Coast", "Fixed the banner."), { status: "ok", kind: "preset", preset: "Coast", themeId: zeal._id });
    await importReports([]);
    expect(TimeEntry.rows).toHaveLength(0);
    await reprocessFlaggedReports();
    expect(TimeEntry.rows).toMatchObject([{ memberId: dev._id, hours: 8 }]);
  });
});
