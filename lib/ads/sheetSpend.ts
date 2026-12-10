import { parseAdsMonth, parseAdsMoney } from "@/lib/themes/googleAdsReport";
import type { AccountSpend, CampaignMonth } from "./spend";

// The no-developer-token route to Google Ads spend (owner, 2026-12-10): a script inside Google Ads (lib/ads/adsScript.ts) writes one row per
// account, campaign and month into a Google Sheet; the app reads that sheet like the sales sheets. Header: Month | Account | Currency | Campaign | Cost.
// Cost is in the account's currency units (not micros). The script rewrites the whole tab each run, so the sheet is always the full picture of the months it covers.

const cell = (c: unknown) => (c === null || c === undefined ? "" : String(c).trim());

/** Sheet rows to accounts with their campaign months, and the earliest month present (the app replaces its stored rows from that month on). */
export function accountsFromSheetRows(rows: unknown[][]): { accounts: AccountSpend[]; sinceMonth: string | null; skipped: number } {
  const hi = rows.findIndex((r) => {
    const l = r.map((c) => cell(c).toLowerCase());
    return l.includes("month") && l.includes("campaign") && l.includes("cost") && l.includes("currency");
  });
  if (hi < 0) throw new Error("No header row found: the sheet needs the columns Month, Account, Currency, Campaign, Cost.");
  const head = rows[hi].map((c) => cell(c).toLowerCase());
  const idx = (n: string) => head.indexOf(n);
  const [iM, iA, iCur, iCam, iCost] = [idx("month"), idx("account"), idx("currency"), idx("campaign"), idx("cost")];

  const byAccount = new Map<string, AccountSpend>();
  let since: string | null = null;
  let skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const month = parseAdsMonth(cell(r[iM]));
    const campaign = cell(r[iCam]);
    const cost = parseAdsMoney(cell(r[iCost]));
    const currency = cell(r[iCur]).toUpperCase();
    if (!month || !campaign || cost === null || cost <= 0 || !currency) {
      if (cell(r[iM]) || campaign) skipped++;
      continue;
    }
    const name = cell(r[iA]) || "Account";
    const key = `${name}|${currency}`;
    const acc = byAccount.get(key) ?? { accountId: key, accountName: name, currency, rows: [] as CampaignMonth[] };
    acc.rows.push({ month, campaign, costMicros: Math.round(cost * 1_000_000) });
    byAccount.set(key, acc);
    if (!since || month < since) since = month;
  }
  return { accounts: [...byAccount.values()], sinceMonth: since, skipped };
}
