import { describe, expect, it } from "vitest";
import { filterPlanToDigitalMarketing, type DmProject } from "./dm-filter";
import type { ImportPlan, PlannedEntry, PlannedMessage } from "./plan";

const msg = (externalId: string, senderName: string): PlannedMessage =>
  ({ spaceExternalId: "s", externalId, senderExternalId: senderName, senderName, postedAt: new Date(), text: "", kind: "REPORT" }) as unknown as PlannedMessage;
const entry = (messageExternalId: string, senderName: string, clientId: string | null, clientRaw = "", start: string | null = null): PlannedEntry =>
  ({ spaceExternalId: "s", messageExternalId, startMessageExternalId: start, ordinal: 0, senderName, clientId, clientRaw }) as unknown as PlannedEntry;
const plan = (messages: PlannedMessage[], entries: PlannedEntry[]): ImportPlan => ({
  month: "2026-11",
  messages,
  entries,
  summary: { messages: messages.length, byKind: {}, entries: entries.length, byState: {}, flags: {} },
});

// Andrew Johnson has two projects; only the marketing one is the team's, so only it exists here.
const marketing: DmProject = {
  id: "p-marketing",
  clientId: "andrew",
  clientNames: ["Andrew Johnson"],
  keywords: ["Andrew Johnson", "Marketing"],
  teamNames: ["Himanshi Makheja", "Ravi Kumar"],
};

describe("filterPlanToDigitalMarketing", () => {
  it("keeps every entry of a team member, unchanged", () => {
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Himanshi Makheja")], [entry("1", "Himanshi Makheja", null)]), [marketing]);
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0]!.projectId).toBeUndefined();
  });

  it("keeps an outsider on the team project and writes the project on the entry", () => {
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Ravi Kumar")], [entry("1", "Ravi Kumar", "andrew", "Andrew Johnson")]), [marketing]);
    expect(out.entries.map((e) => e.projectId)).toEqual(["p-marketing"]);
  });

  it("keeps an outsider who names the team project, even if not on its team", () => {
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Neil Shah")], [entry("1", "Neil Shah", "andrew", "Andrew Johnson | Marketing")]), [marketing]);
    expect(out.entries.map((e) => e.projectId)).toEqual(["p-marketing"]);
  });

  it("keeps an outsider's hours on a client the team has a project with, even when the poster is not on the project (owner 2026-11-21)", () => {
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Neil Shah")], [entry("1", "Neil Shah", "andrew", "Andrew Johnson")]), [marketing]);
    expect(out.entries.map((e) => e.projectId)).toEqual(["p-marketing"]);
    expect(out.messages).toHaveLength(1);
  });

  it("drops an outsider on a client the team has no project with, or with no client", () => {
    const out = filterPlanToDigitalMarketing(
      plan([msg("1", "Ravi Kumar"), msg("2", "Ravi Kumar")], [entry("1", "Ravi Kumar", "other"), entry("2", "Ravi Kumar", null)]),
      [marketing]
    );
    expect(out.entries).toHaveLength(0);
  });

  it("identifies an outsider's unmatched client among the clients they are on, and keeps the entry", () => {
    const tim: DmProject = {
      id: "p-tim",
      clientId: "tim",
      clientNames: ["Tim Fitz"],
      keywords: ["Tim Fitz"],
      teamNames: ["Shefali Shrivastava", "Hamza Jawadwala"],
    };
    const flagged = (e: PlannedEntry): PlannedEntry => ({ ...e, flags: ["UNKNOWN_CLIENT"], state: "NEEDS_REVIEW" }) as PlannedEntry;
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Shefali Shrivastava")], [flagged(entry("1", "Shefali Shrivastava", null, "Tim Fitzz | Adnan"))]), [
      tim,
      marketing,
    ]);
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0]).toMatchObject({ clientId: "tim", projectId: "p-tim", state: "PARSED", flags: [] });
  });

  it("identifies an unmatched client by its whole name for anyone, but still drops a name that matches no team client or only a first name", () => {
    const tim: DmProject = { id: "p-tim", clientId: "tim", clientNames: ["Tim Fitz"], keywords: ["Tim Fitz"], teamNames: ["Shefali Shrivastava"] };
    const out = filterPlanToDigitalMarketing(
      plan(
        [msg("1", "Shefali Shrivastava"), msg("2", "Neil Shah"), msg("3", "Neil Shah")],
        [
          entry("1", "Shefali Shrivastava", null, "Jessica Gatt | Shraddha"),
          entry("2", "Neil Shah", null, "Tim Fitz | Adnan"),
          entry("3", "Neil Shah", null, "Tim | Adnan"),
        ]
      ),
      [tim]
    );
    expect(out.entries.map((e) => e.messageExternalId)).toEqual(["2"]);
    expect(out.entries[0]).toMatchObject({ clientId: "tim", projectId: "p-tim" });
  });

  it("keeps an outsider on several team projects of the client, with no project written", () => {
    const second: DmProject = { ...marketing, id: "p-second", keywords: ["Andrew Johnson", "Ads"] };
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Ravi Kumar")], [entry("1", "Ravi Kumar", "andrew", "Andrew Johnson")]), [marketing, second]);
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0]!.projectId).toBeUndefined();
  });

  it("drops a team member's no-client entry for a client the owner declared not Digital Marketing, but never one with a matched client", () => {
    const out = filterPlanToDigitalMarketing(
      plan(
        [msg("1", "Himanshi Makheja"), msg("2", "Himanshi Makheja"), msg("3", "Himanshi Makheja"), msg("4", "Himanshi Makheja")],
        [
          entry("1", "Himanshi Makheja", null, "Sandra Rose"),
          entry("2", "Himanshi Makheja", null, "Kutaisi Airport Car Rental"),
          entry("3", "Himanshi Makheja", "andrew", "Sandra Rose"),
          entry("4", "Himanshi Makheja", null, "Hajara Hussain | Direct"),
        ]
      ),
      [marketing]
    );
    expect(out.entries.map((e) => e.messageExternalId)).toEqual(["3", "4"]);
  });

  it("keeps the start message of a timer pair that is kept", () => {
    const p = plan([msg("on", "Ravi Kumar"), msg("off", "Ravi Kumar")], [entry("off", "Ravi Kumar", "andrew", "Andrew Johnson", "on")]);
    expect(filterPlanToDigitalMarketing(p, [marketing]).messages.map((m) => m.externalId)).toEqual(["on", "off"]);
  });

  it("drops an outsider's report for a listed other-team profile (Andrew Johnson: Ashfaque), and no other client's", () => {
    const hasan: DmProject = { ...marketing, id: "p-hasan", keywords: [], profileNames: ["Hasan"] };
    const e = (who: string, raw: string, profile: string | null, clientId = "andrew") => ({ ...entry("1", who, clientId, raw), profile }) as PlannedEntry;
    const run = (en: PlannedEntry, projects = [hasan]) => filterPlanToDigitalMarketing(plan([msg("1", en.senderName)], [en]), projects).entries;
    expect(run(e("Prashik S", "Andrew Johnson | Ashfaque", "Ashfaque"))).toHaveLength(0);
    expect(run(e("Prashik S", "Andrew Johnson | Hasan", "Hasan"))).toHaveLength(1);
    expect(run(e("Prashik S", "Andrew Johnson | Adnan", "Adnan"))).toHaveLength(1);
    expect(run(e("Prashik S", "Andrew Johnson", null))).toHaveLength(1);
    const other: DmProject = { ...marketing, id: "p-sal", clientId: "sal", clientNames: ["Sal Joya"], keywords: [], profileNames: ["Farida"] };
    expect(run(e("Manthan G", "Sal Joya | Direct (AmpmFlorist)", "Direct", "sal"), [other])).toHaveLength(1);
  });
  it("places an outsider's report on the project whose Upwork profile it names, even when she is listed on another project (Pramesh Baskota)", () => {
    const old: DmProject = { ...marketing, id: "p-old", keywords: [], teamNames: ["Shumaila Anjum"], profileNames: ["Ashfaque"] };
    const live: DmProject = { ...marketing, id: "p-live", keywords: [], teamNames: [], profileNames: ["Sapana"] };
    const e = { ...entry("1", "Shumaila Anjum", "andrew", "DM | Andrew Johnson | Sapana - 15 hours"), profile: "Sapana" } as PlannedEntry;
    const out = filterPlanToDigitalMarketing(plan([msg("1", "Shumaila Anjum")], [e]), [old, live]);
    expect(out.entries[0]!.projectId).toBe("p-live");
  });
});
