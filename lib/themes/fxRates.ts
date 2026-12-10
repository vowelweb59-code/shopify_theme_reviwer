// The exchange rate behind Cost vs Earning (owner, 2026-12-10): salaries are paid on the 7th, so each month's INR costs are converted at the
// USD to INR rate on the 7th of that month. A month with no stored rate (and the "undated" hand-entered days) uses the fallback rate the page
// lets the person edit. Pure rules: scripts/fetch-fx-rates.ts fetches and stores the rates.

/** The day of the month salaries are paid. */
export const PAY_DAY = 7;

export type MonthRate = { month: string; inrPerUsd: number };

/**
 * One rate per month from a daily series ("YYYY-MM-DD" -> INR per USD): the latest day on or before the 7th (a weekend or holiday has no
 * rate, so the business day before is used). A month whose series starts after its 7th gets none. Returns month -> { rate, date }.
 */
export function monthlyRates(series: Record<string, number>, months: string[]): Map<string, { inrPerUsd: number; date: string }> {
  const days = Object.keys(series).sort();
  const out = new Map<string, { inrPerUsd: number; date: string }>();
  for (const month of months) {
    const limit = `${month}-${String(PAY_DAY).padStart(2, "0")}`;
    let best: string | null = null;
    for (const d of days) {
      if (d > limit) break;
      best = d;
    }
    // Only a rate from the same or the previous month's last days counts: a series that simply ends earlier is not a rate for this month.
    if (best && best >= prevMonthStart(month)) out.set(month, { inrPerUsd: series[best], date: best });
  }
  return out;
}

function prevMonthStart(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
}

/** month -> rate; any month without a stored rate (or an "undated" key) gets the fallback. */
export function makeRateFor(rates: MonthRate[], fallback: number): (month: string) => number {
  const by = new Map(rates.filter((r) => r.inrPerUsd > 0).map((r) => [r.month, r.inrPerUsd]));
  const safe = fallback > 0 ? fallback : 1;
  return (month) => by.get(month) ?? safe;
}
