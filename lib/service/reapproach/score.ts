// "Approach again" shortlist (owner, 2026-12-15): which finished clients are worth contacting for new work, from data the app already has
// (review stars, what the work was worth, how long ago the last report was). It does NOT read Chat: the wording of a space can change the
// picture, so a Chat pass may refine this later. Pure and tested.

export interface ClosedProject {
  id: string;
  name: string;
  status: string;
  reviewRating: number | null;
  /** Dollars-in-cents the project was worth (price, or hours x rate); null when it cannot be worked out. */
  valueCents: number | null;
  /** Reported minutes, all time. */
  minutes: number;
  /** Last report day (YYYY-MM-DD) or "". */
  lastReport: string;
}

export interface Prospect {
  key: string;
  name: string;
  projects: string[];
  bestRating: number | null;
  valueCents: number;
  hours: number;
  lastReport: string;
  monthsSince: number | null;
  score: number;
  reasons: string[];
}

export const monthsBetween = (from: string, today: string): number | null => {
  if (!from) return null;
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return Math.max(0, (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0));
};

/** One client (its finished projects) to a score. Returns null when the client should not be approached (a 1-2 star review). */
export function scoreProspect(key: string, name: string, projects: ClosedProject[], today: string): Prospect | null {
  const rated = projects.map((p) => p.reviewRating).filter((r): r is number => r != null);
  const bestRating = rated.length ? Math.max(...rated) : null;
  const worstRating = rated.length ? Math.min(...rated) : null;
  if (worstRating !== null && worstRating <= 2) return null;
  const valueCents = projects.reduce((n, p) => n + (p.valueCents ?? 0), 0);
  const hours = projects.reduce((n, p) => n + p.minutes, 0) / 60;
  const lastReport = projects.reduce((m, p) => (p.lastReport > m ? p.lastReport : m), "");
  const monthsSince = monthsBetween(lastReport, today);
  const reasons: string[] = [];
  let score = 0;

  if (bestRating === 5) {
    score += 4;
    reasons.push("5-star review");
  } else if (bestRating === 4) {
    score += 3;
    reasons.push("4-star review");
  } else if (bestRating === 3) {
    score += 1;
    reasons.push("3-star review");
  } else {
    score += 1.5;
    reasons.push("no review yet");
  }

  const dollars = valueCents / 100;
  if (dollars >= 2000) {
    score += 3;
    reasons.push("large engagement");
  } else if (dollars >= 500) {
    score += 2;
    reasons.push("solid engagement");
  } else if (dollars > 0) score += 1;
  if (projects.length > 1) {
    score += 1.5;
    reasons.push(`${projects.length} projects with us (repeat client)`);
  }

  // Recent enough to remember us, not so fresh that the work is still settling; the warm window is 1 to 12 months.
  if (monthsSince === null) score -= 1;
  else if (monthsSince < 1) {
    score += 0.5;
    reasons.push("finished under a month ago");
  } else if (monthsSince <= 12) {
    score += 2;
    reasons.push(`last report ${monthsSince} mo ago`);
  } else if (monthsSince <= 24) {
    score += 0.5;
    reasons.push(`last report ${monthsSince} mo ago`);
  } else reasons.push(`last report ${monthsSince} mo ago (cold)`);

  return { key, name, projects: projects.map((p) => p.name), bestRating, valueCents, hours, lastReport, monthsSince, score, reasons };
}

/** Clients to approach: finished work only, none with a project still running; best score first. */
export function rankProspects(groups: Array<{ key: string; name: string; projects: ClosedProject[]; hasOpenProject: boolean }>, today: string): Prospect[] {
  return groups
    .filter((g) => !g.hasOpenProject && g.projects.length > 0)
    .map((g) => scoreProspect(g.key, g.name, g.projects, today))
    .filter((p): p is Prospect => p !== null)
    .sort((a, b) => b.score - a.score || b.valueCents - a.valueCents || a.name.localeCompare(b.name));
}
