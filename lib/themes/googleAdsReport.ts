// Reads a Google Ads report export (campaign cost by day or month) into monthly spend per theme, for the Google Ads column of Cost vs Earning
// (owner, 2026-12-10: "import a Google Ads report"). Pure rules, no database: `scripts/import-google-ads.ts` reads the file and writes the result.
//
// The export has a few title lines, then a header row with at least a month or day column, a Campaign column and a Cost column
// ("Cost", "Cost (USD)", "Cost (INR)"). Campaigns are given to a theme when exactly one theme name appears in the campaign name as a whole word,
// or by an explicit `campaign text = Theme` mapping that beats the name match. Anything else is returned unmapped, never guessed.

export type AdsRow = { month: string; campaign: string; cost: number };
export type ParsedAdsReport = { rows: AdsRow[]; currency: string | null; skipped: number };
export type ThemeRef = { id: string; name: string };
export type AdsMapping = { byTheme: Map<string, Map<string, number>>; unmapped: { campaign: string; cost: number; reason: string }[] };

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  sept: "09",
  oct: "10",
  nov: "11",
  dec: "12",
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

/** "2026-12", "2026-12-05", "Dec 2026", "December 2026", "Dec 5, 2026" -> "2026-12"; null when it is not a date this can read. */
export function parseAdsMonth(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, " ");
  let m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(s);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2]}`;
  m = /^([A-Za-z]{3,9})\.?(?: \d{1,2},?)? (\d{4})$/.exec(s);
  if (m) {
    const mm = MONTHS[m[1].toLowerCase()];
    return mm ? `${m[2]}-${mm}` : null;
  }
  return null;
}

/** "$1,234.50", "US$12", "₹1,23,456", "1234.5 INR" -> number; null when there is no number. */
export function parseAdsMoney(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const cell = (c: unknown) => (c === null || c === undefined ? "" : String(c).trim());

/** Rows as the sheet reader gives them (arrays of cells). Throws when no header row with a date, Campaign and Cost column is found. */
export function parseAdsReport(grid: unknown[][]): ParsedAdsReport {
  let header = -1;
  let iDate = -1;
  let iCampaign = -1;
  let iCost = -1;
  let currency: string | null = null;
  for (let r = 0; r < Math.min(grid.length, 30) && header < 0; r++) {
    const cells = grid[r].map((c) => cell(c).toLowerCase());
    const d = cells.findIndex((c) => c === "month" || c === "day" || c === "date" || c === "month of year" || c === "week");
    const c = cells.findIndex((x) => x === "campaign" || x === "campaign name");
    const k = cells.findIndex((x) => x === "cost" || /^cost\s*\(/.test(x));
    if (d >= 0 && c >= 0 && k >= 0) {
      header = r;
      iDate = d;
      iCampaign = c;
      iCost = k;
      currency = /^cost\s*\(([a-z]{3})\)/.exec(cells[k])?.[1]?.toUpperCase() ?? null;
    }
  }
  if (header < 0) throw new Error("No header row found: the report needs a Month (or Day), a Campaign and a Cost column.");
  if (cell(grid[header][iDate]).toLowerCase() === "week") throw new Error("Weekly reports cannot be split into months: export by Day or Month.");

  const rows: AdsRow[] = [];
  let skipped = 0;
  for (const r of grid.slice(header + 1)) {
    const campaign = cell(r[iCampaign]);
    const month = parseAdsMonth(cell(r[iDate]));
    const cost = parseAdsMoney(cell(r[iCost]));
    // Totals rows ("Total: ...") and blank lines have no month; they are skipped, not an error.
    if (!campaign || month === null || cost === null || /^total/i.test(campaign)) {
      if (campaign || cell(r[iDate])) skipped++;
      continue;
    }
    rows.push({ month, campaign, cost });
  }
  return { rows, currency, skipped };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Gives each campaign's cost to a theme. `explicit` ("text in campaign name" -> theme name, case ignored) wins over the name match.
 * A campaign naming two themes, or none, stays unmapped with the reason.
 */
export function mapAdsToThemes(rows: AdsRow[], themes: ThemeRef[], explicit: [string, string][] = []): AdsMapping {
  const byName = new Map(themes.map((t) => [t.name.toLowerCase(), t]));
  const explicitRules = explicit.map(([text, name]) => {
    const theme = byName.get(name.trim().toLowerCase());
    if (!theme) throw new Error(`--map: no theme named "${name}".`);
    return { text: text.trim().toLowerCase(), theme };
  });
  const matchers = themes.map((t) => ({ t, re: new RegExp(`(^|[^A-Za-z0-9])${escapeRe(t.name)}($|[^A-Za-z0-9])`, "i") }));
  const byTheme = new Map<string, Map<string, number>>();
  const unmapped = new Map<string, { campaign: string; cost: number; reason: string }>();

  for (const row of rows) {
    const hit = explicitRules.find((e) => e.text && row.campaign.toLowerCase().includes(e.text));
    const named = hit ? [hit.theme] : matchers.filter((m) => m.re.test(row.campaign)).map((m) => m.t);
    if (named.length === 1) {
      const months = byTheme.get(named[0].id) ?? new Map<string, number>();
      months.set(row.month, (months.get(row.month) ?? 0) + row.cost);
      byTheme.set(named[0].id, months);
    } else {
      const reason = named.length === 0 ? "no theme name in the campaign name" : `names several themes (${named.map((t) => t.name).join(", ")})`;
      const cur = unmapped.get(row.campaign) ?? { campaign: row.campaign, cost: 0, reason };
      cur.cost += row.cost;
      unmapped.set(row.campaign, cur);
    }
  }
  return { byTheme, unmapped: [...unmapped.values()].sort((a, b) => b.cost - a.cost) };
}
