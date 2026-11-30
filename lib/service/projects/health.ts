// "Going in the incorrect direction" (owner, 2026-11-28): the numeric half of a project's red flag. The chat half is judged by Claude Code from the
// project's Chat space (lib/service/import/space-review.ts `health`). Thresholds are my choice, change on request. Pure.

export interface HealthNumbers {
  status: string;
  kind: "hourly" | "fixed" | "unset";
  /** The current weekly limit of an hourly contract, in minutes. */
  weeklyLimitMinutes: number | null;
  /** Fixed price without an hourly rate: the workable minutes (price / $15 an hour). A fixed project billed by the hours has no cap, so null. */
  workableMinutes: number | null;
  /** All-time minutes reported on the project, by everyone. */
  totalMinutes: number;
  /** Minutes reported in the CURRENT week so far, then in each earlier week, newest first (index 0 = this week, 1 = last week, ...). */
  weekMinutes: number[];
  /** IST date of the newest report by anyone, or null. */
  lastReportDay: string | null;
  today: string;
}

export interface HealthReason {
  kind: "chat" | "numbers";
  /** A short label for THIS project's trouble ("Client unhappy", "Short of quota"), shown on the tag instead of one fixed wording. */
  tag: string;
  text: string;
  threads?: string | null;
}

export const OVER_LIMIT_TOLERANCE = 1.1; // a few minutes over the weekly limit is not "going the wrong way": more than 10% over is
export const SILENT_DAYS = 10; // no report at all for this long on a project that is still running
export const SHORT_RATIO = 0.9; // the last FULL week below this share of the weekly limit is "short of the quota"
export const FALLING_RATIO = 0.4; // last two full weeks below this share of the four weeks before them
export const FALLING_MIN_USUAL_MINUTES = 6 * 60; // ... but only when the usual week was at least this much

const h = (m: number) => `${Math.round((m / 60) * 10) / 10} h`;
const RUNNING = new Set(["ACTIVE", "BLOCKED", "PARTIAL_HOLD"]);

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The numbers that say a RUNNING project is off course; an on-hold or closed project has none (they only carry the chat flag). */
export function numberReasons(p: HealthNumbers): HealthReason[] {
  if (!RUNNING.has(p.status)) return [];
  const out: HealthReason[] = [];
  const week = p.weekMinutes[0] ?? 0;

  if (p.kind === "hourly" && p.weeklyLimitMinutes && p.weeklyLimitMinutes > 0 && week > p.weeklyLimitMinutes * OVER_LIMIT_TOLERANCE) {
    out.push({ kind: "numbers", tag: "Over weekly limit", text: `Over the weekly limit: ${h(week)} reported this week against ${h(p.weeklyLimitMinutes)}.` });
  }
  if (p.kind === "fixed" && p.workableMinutes && p.totalMinutes > p.workableMinutes) {
    out.push({
      kind: "numbers",
      tag: "Budget used up",
      text: `Fixed budget used up: ${h(p.totalMinutes)} worked of ${h(p.workableMinutes)} the price covers.`,
    });
  }

  // Short of the quota (owner 2026-11-28): the hours come from the reports (project tab), never from what the Chat says. Judged on the last full
  // week, because this week is still running; only for a project that has had reports lately, so a paused one is not reported twice.
  const lastFull = p.weekMinutes[1] ?? 0;
  if (
    p.kind === "hourly" &&
    p.weeklyLimitMinutes &&
    p.weeklyLimitMinutes > 0 &&
    lastFull < p.weeklyLimitMinutes * SHORT_RATIO &&
    p.lastReportDay &&
    daysBetween(p.lastReportDay, p.today) < SILENT_DAYS
  ) {
    out.push({
      kind: "numbers",
      tag: "Short of quota",
      text: `Short of the weekly quota: ${h(lastFull)} reported last week against ${h(p.weeklyLimitMinutes)}.`,
    });
  }

  // Hours falling away: the last two FULL weeks (this week is still running) against the four before them.
  const recent = ((p.weekMinutes[1] ?? 0) + (p.weekMinutes[2] ?? 0)) / 2;
  const usual = (p.weekMinutes.slice(3, 7).reduce((a, b) => a + b, 0) || 0) / 4;
  if (usual >= FALLING_MIN_USUAL_MINUTES && recent < usual * FALLING_RATIO) {
    out.push({ kind: "numbers", tag: "Hours falling", text: `Hours are falling: about ${h(recent)} a week lately against ${h(usual)} before.` });
  }

  if (p.lastReportDay) {
    const quiet = daysBetween(p.lastReportDay, p.today);
    if (quiet >= SILENT_DAYS) out.push({ kind: "numbers", tag: `No report ${quiet} days`, text: `No report for ${quiet} days (last ${p.lastReportDay}).` });
  }
  return out;
}

export const NO_SPACE_MINUTES = 5 * 60; // hours reported in the last two weeks that a project with no Chat space should not have

/**
 * A running project with no Chat space connected is not judged on its hours (it has not really started), but one that is already taking real
 * hours without a space is flagged (owner 2026-11-30): this week plus last week at NO_SPACE_MINUTES or more.
 */
export function noSpaceReason(status: string, weekMinutes: readonly number[]): HealthReason | null {
  if (!RUNNING.has(status)) return null;
  const recent = (weekMinutes[0] ?? 0) + (weekMinutes[1] ?? 0);
  return recent >= NO_SPACE_MINUTES
    ? { kind: "numbers", tag: "No Chat space", text: `${h(recent)} reported in the last two weeks, but no Chat space is connected to this project yet.` }
    : null;
}

export type ChatHealth = { level: "ok" | "watch" | "red"; reasons: Array<{ text: string; tag?: string | null; threads?: string | null }> };

// A reason stored before Claude wrote tags has none: pick the nearest label from its wording. First match wins.
const TAG_WORDS: Array<[RegExp, string]> = [
  [/suspend|disapprov|banned|blocked account|account.*(?:locked|restricted)/i, "Account suspended"],
  [/threat|leave|cancel|stop working|look for another|end the (?:contract|engagement)|discourag|doubt about continuing|paused/i, "At risk of leaving"],
  [/unhappy|upset|complain|angry|frustrat|escalat|not happy/i, "Client unhappy"],
  [/dispute|refund|payment|invoice|not pay|charge/i, "Payment or hours dispute"],
  [/deadline|slipp|missed|overdue|late|launch.*(?:target|date)/i, "Deadline missed"],
  [/no sale|no purchase|roas|low conversion|weak result|results? (?:are|is) weak|no result|rankings? fell|fell from/i, "No results yet"],
  [/rework|repeated mistake|error|wrong|bug|broke|fail/i, "Mistakes or rework"],
  [
    /not (?:replied|answered|responded|reviewed)|no (?:client )?(?:reply|answer|response|feedback)|awaiting|waiting for (?:the )?client|client has not|slow repl/i,
    "Waiting on client",
  ],
  [/blocked|stalled|no progress|not started|still not/i, "Work blocked"],
];
export function tagFromText(text: string): string {
  return TAG_WORDS.find(([re]) => re.test(text))?.[1] ?? "Needs attention";
}

export interface ProjectHealth {
  /** The distinct tags of this project's reasons, in the order of the reasons (the chat ones first, then the numbers). */
  tags: string[];
  red: boolean;
  /** A milder chat concern ("watch"): shown, not red. */
  watch: boolean;
  reasons: HealthReason[];
}

/** One project's flag: red when ANY chat space of it is judged red or ANY numeric signal fires. */
const HOURS_TALK = /\b(hours?|hrs?|quota|weekly limit|timer)\b/i;
const SHORTFALL_TALK = /\b(short|shortfall|fall(?:s|ing)?|below|under|behind|less|missing|not (?:met|completed|reached)|incomplete)\b/i;
/** Hours and quota are judged from the reports, not from the Chat: a Chat reason that is about hours falling short is dropped (the numbers say it). */
const aboutHoursShortfall = (text: string) => HOURS_TALK.test(text) && SHORTFALL_TALK.test(text);

export function combineHealth(chatIn: readonly ChatHealth[], numbers: readonly HealthReason[]): ProjectHealth {
  const chat = chatIn.map((c) => {
    const reasons = c.reasons.filter((r) => !aboutHoursShortfall(r.text));
    return reasons.length === 0 && c.level !== "ok" && c.reasons.length > 0 ? { level: "ok" as const, reasons } : { ...c, reasons };
  });
  const reasons: HealthReason[] = [
    ...chat
      .filter((c) => c.level !== "ok")
      .flatMap((c) => c.reasons.map((r) => ({ kind: "chat" as const, tag: r.tag?.trim() || tagFromText(r.text), text: r.text, threads: r.threads ?? null }))),
    ...numbers,
  ];
  return {
    tags: [...new Set(reasons.map((r) => r.tag))].sort((x, y) => Number(x === "Needs attention") - Number(y === "Needs attention")),
    red: numbers.length > 0 || chat.some((c) => c.level === "red"),
    watch: chat.some((c) => c.level === "watch"),
    reasons,
  };
}
