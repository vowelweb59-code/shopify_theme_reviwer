// The running costs of a sales period that are not build hours (owner 2026-12-07):
//  - Google Ads spend per theme and month;
//  - the ads manager's monthly pay (5,000 INR a month), split each month over the themes they advertise, by each theme's ad spend that month
//    (equally over the themes that sold that month when none of them had ad spend recorded);
//  - the owner's commission: a fixed amount per net sale on every theme, except the sales of the theme's first month with sales.
// All amounts here are USD; the caller converts the INR settings with the page's rate.

export type SalesMonth = { themeId: string; month: string; netSales: number };
export type AdSpendInput = { themeId: string; month: string; usd: number };
export type Extras = { adsUsd: number; adsManagerUsd: number; commissionUsd: number; commissionSales: number };

const round2 = (n: number) => Math.round(n * 100) / 100;
const inRange = (month: string, from: string | null, to: string | null) => (!from || month >= from) && (!to || month <= to);

/** Each theme's first month with sales (over all sales, not just the chosen period). */
export function firstSaleMonths(sales: SalesMonth[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const s of sales) first.set(s.themeId, !first.has(s.themeId) || s.month < first.get(s.themeId)! ? s.month : first.get(s.themeId)!);
  return first;
}

const at = (v: number | ((month: string) => number), month: string) => (typeof v === "function" ? v(month) : v);

export function costExtras(opts: {
  sales: SalesMonth[];
  adSpend: AdSpendInput[];
  adsManagerThemeIds: Set<string>;
  /** USD, or a function of the month (the INR amount converted at that month's rate). */
  adsManagerMonthlyUsd: number | ((month: string) => number);
  commissionPerSaleUsd: number | ((month: string) => number);
  from: string | null;
  to: string | null;
}): Map<string, Extras> {
  const out = new Map<string, Extras>();
  const get = (id: string) => {
    const e = out.get(id) ?? { adsUsd: 0, adsManagerUsd: 0, commissionUsd: 0, commissionSales: 0 };
    out.set(id, e);
    return e;
  };
  const first = firstSaleMonths(opts.sales);

  for (const a of opts.adSpend) if (inRange(a.month, opts.from, opts.to)) get(a.themeId).adsUsd += a.usd;

  // Commission on net sales (refunds subtract), never on the first month the theme sold.
  for (const s of opts.sales) {
    const perSale = at(opts.commissionPerSaleUsd, s.month);
    if (perSale <= 0 || !inRange(s.month, opts.from, opts.to) || s.month <= (first.get(s.themeId) ?? s.month)) continue;
    const e = get(s.themeId);
    e.commissionSales += s.netSales;
    e.commissionUsd += s.netSales * perSale;
  }

  // The ads manager's month, split over their themes by ad spend.
  if (opts.adsManagerThemeIds.size > 0) {
    const months = new Set<string>();
    for (const s of opts.sales) if (opts.adsManagerThemeIds.has(s.themeId) && inRange(s.month, opts.from, opts.to)) months.add(s.month);
    for (const a of opts.adSpend) if (opts.adsManagerThemeIds.has(a.themeId) && inRange(a.month, opts.from, opts.to)) months.add(a.month);
    for (const month of months) {
      const monthlyUsd = at(opts.adsManagerMonthlyUsd, month);
      if (monthlyUsd <= 0) continue;
      const spend = new Map<string, number>();
      for (const a of opts.adSpend)
        if (a.month === month && opts.adsManagerThemeIds.has(a.themeId) && a.usd > 0) spend.set(a.themeId, (spend.get(a.themeId) ?? 0) + a.usd);
      const weights = spend.size
        ? spend
        : new Map(opts.sales.filter((s) => s.month === month && opts.adsManagerThemeIds.has(s.themeId)).map((s) => [s.themeId, 1] as const));
      const total = [...weights.values()].reduce((n, w) => n + w, 0);
      if (total <= 0) continue;
      for (const [themeId, w] of weights) get(themeId).adsManagerUsd += (monthlyUsd * w) / total;
    }
  }

  for (const e of out.values()) {
    e.adsUsd = round2(e.adsUsd);
    e.adsManagerUsd = round2(e.adsManagerUsd);
    e.commissionUsd = round2(e.commissionUsd);
  }
  return out;
}
