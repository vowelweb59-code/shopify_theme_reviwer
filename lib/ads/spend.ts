import { AdsCampaignMap } from "@/models/ads-campaign-map";
import { AdsConnection } from "@/models/ads-connection";
import { AdSpend, CostSettings } from "@/models/cost-settings";
import { FxRate } from "@/models/fx-rate";
import { Theme } from "@/models/theme";
import { adsAccessToken, hasDeveloperToken, loadAdsConnection, listAdsAccounts, type AdsAccount } from "@/lib/ads/googleAds";
import { accountInfoFromRows, accountsFromSheetRows } from "@/lib/ads/sheetSpend";
import { serviceChatGet, serviceChatToken } from "@/lib/service/chat/google";
import { serviceRefreshToken } from "@/lib/service/chat/sync";
import { spreadsheetIdFromUrl } from "@/lib/sales/sheetUrl";
import { makeRateFor } from "@/lib/themes/fxRates";
import { mapAdsToThemes, type AdsRow } from "@/lib/themes/googleAdsReport";

// Reads Google Ads campaign cost by month for every account the connected Google user can open, puts it in USD, gives each campaign to a theme
// and stores it in the Google Ads column of Cost vs Earning (owner, 2026-12-10: "connect the account so it fetches by itself").
// The rules that need no network are pure and tested (spend.test.ts); the Google calls are in `fetchAccountSpend`.

export type CampaignMonth = { month: string; campaign: string; costMicros: number };
export type AccountSpend = { accountId: string; accountName: string | null; currency: string; rows: CampaignMonth[] };

/** `segments.month` comes back as "2026-11-01"; cost_micros is a string of millionths of the account's currency. */
export function rowsFromResults(
  results: { campaign?: { name?: string }; segments?: { month?: string }; metrics?: { costMicros?: string | number } }[]
): CampaignMonth[] {
  const out: CampaignMonth[] = [];
  for (const r of results) {
    const month = r.segments?.month?.slice(0, 7);
    const campaign = r.campaign?.name;
    const costMicros = Number(r.metrics?.costMicros ?? 0);
    if (!month || !/^\d{4}-\d{2}$/.test(month) || !campaign || !Number.isFinite(costMicros) || costMicros <= 0) continue;
    out.push({ month, campaign, costMicros });
  }
  return out;
}

/** An account's cost in USD for one month; null for a currency this app cannot convert (only USD and INR). */
export function toUsd(costMicros: number, currency: string, month: string, rateFor: (month: string) => number): number | null {
  const units = costMicros / 1_000_000;
  if (currency === "USD") return units;
  if (currency === "INR") return units / rateFor(month);
  return null;
}

/** Every account's rows as one list of USD rows for the mapper, plus the accounts whose currency could not be converted. */
export function usdRows(accounts: AccountSpend[], rateFor: (month: string) => number): { rows: AdsRow[]; skipped: { account: string; currency: string }[] } {
  const rows: AdsRow[] = [];
  const skipped: { account: string; currency: string }[] = [];
  for (const a of accounts) {
    let any = false;
    for (const r of a.rows) {
      const usd = toUsd(r.costMicros, a.currency, r.month, rateFor);
      if (usd === null) {
        any = true;
        continue;
      }
      rows.push({ month: r.month, campaign: r.campaign, cost: usd });
    }
    if (any) skipped.push({ account: a.accountName ?? a.accountId, currency: a.currency });
  }
  return { rows, skipped };
}

// --- Google calls -------------------------------------------------------------

const API = () => `https://googleads.googleapis.com/${process.env.GOOGLE_ADS_API_VERSION ?? "v22"}`;
const hdrs = (token: string, login?: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
  "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN ?? "",
  "Content-Type": "application/json",
  ...(login ? { "login-customer-id": login } : {}),
});

async function search<T>(token: string, customerId: string, login: string | undefined, query: string, fetcher: typeof fetch): Promise<T[]> {
  const out: T[] = [];
  let pageToken: string | undefined;
  do {
    const res = await fetcher(`${API()}/customers/${customerId}/googleAds:search`, {
      method: "POST",
      headers: hdrs(token, login),
      body: JSON.stringify({ query, ...(pageToken ? { pageToken } : {}) }),
    });
    const body = (await res.json().catch(() => null)) as { results?: T[]; nextPageToken?: string; error?: { message?: string } } | null;
    if (!res.ok) throw new Error(body?.error?.message ?? `Google Ads returned ${res.status}.`);
    out.push(...(body?.results ?? []));
    pageToken = body?.nextPageToken;
  } while (pageToken);
  return out;
}

export type SpendTarget = { id: string; name: string | null; currency: string; login?: string };

/** The accounts to read: every non-manager account the user opens directly, and the client accounts under each manager account. */
export async function spendTargets(
  token: string,
  accounts: AdsAccount[],
  fetcher: typeof fetch = fetch
): Promise<{ targets: SpendTarget[]; errors: string[] }> {
  const targets = new Map<string, SpendTarget>();
  const errors: string[] = [];
  for (const a of accounts) {
    if (a.error) {
      errors.push(`${a.id}: ${a.error}`);
      continue;
    }
    if (!a.manager) {
      targets.set(a.id, { id: a.id, name: a.name, currency: a.currency ?? "USD" });
      continue;
    }
    try {
      const kids = await search<{ customerClient?: { id?: string; descriptiveName?: string; currencyCode?: string } }>(
        token,
        a.id,
        a.id,
        "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code FROM customer_client WHERE customer_client.manager = FALSE AND customer_client.status = 'ENABLED'",
        fetcher
      );
      for (const k of kids) {
        const c = k.customerClient;
        if (c?.id && !targets.has(c.id)) targets.set(c.id, { id: c.id, name: c.descriptiveName ?? null, currency: c.currencyCode ?? "USD", login: a.id });
      }
    } catch (e) {
      errors.push(`${a.name ?? a.id}: ${e instanceof Error ? e.message : "could not list its client accounts"}`);
    }
  }
  return { targets: [...targets.values()], errors };
}

export async function fetchAccountSpend(token: string, t: SpendTarget, fromDay: string, toDay: string, fetcher: typeof fetch = fetch): Promise<AccountSpend> {
  const results = await search<Parameters<typeof rowsFromResults>[0][number]>(
    token,
    t.id,
    t.login,
    `SELECT campaign.name, segments.month, metrics.cost_micros FROM campaign WHERE segments.date BETWEEN '${fromDay}' AND '${toDay}' AND metrics.cost_micros > 0`,
    fetcher
  );
  return { accountId: t.id, accountName: t.name, currency: t.currency, rows: rowsFromResults(results) };
}

// --- the sync -------------------------------------------------------------------

export type AdsSyncResult = {
  at: string;
  sinceMonth: string;
  accounts: number;
  rowsWritten: number;
  totalUsd: number;
  unmapped: { campaign: string; usd: number; reason: string }[];
  problems: string[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const istToday = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Reads the cost from `sinceMonth` (YYYY-MM) to today and replaces the stored Google Ads rows for those months. Typed (manual) rows are never touched. */
export async function syncAdsSpend(sinceMonth: string, fetcher: typeof fetch = fetch): Promise<AdsSyncResult> {
  const connection = await loadAdsConnection();
  if (!connection || connection.status !== "active") throw new Error("Google Ads is not connected.");
  if (!hasDeveloperToken()) throw new Error("GOOGLE_ADS_DEVELOPER_TOKEN is not set on the server.");
  const token = await adsAccessToken(connection);
  const problems: string[] = [];

  const { targets, errors } = await spendTargets(token, await listAdsAccounts(token, fetcher), fetcher);
  problems.push(...errors);
  const today = istToday();
  const accounts: AccountSpend[] = [];
  for (const t of targets) {
    try {
      accounts.push(await fetchAccountSpend(token, t, `${sinceMonth}-01`, today, fetcher));
    } catch (e) {
      problems.push(`${t.name ?? t.id}: ${e instanceof Error ? e.message : "could not read its spend"}`);
    }
  }

  return storeSpend(accounts, sinceMonth, problems, "api");
}

/** Puts accounts' spend in USD, gives each campaign to a theme and replaces the stored Google Ads rows from `sinceMonth` on. Shared by the API and the sheet source. */
export async function storeSpend(accounts: AccountSpend[], sinceMonth: string, problems: string[], source: "api" | "sheet"): Promise<AdsSyncResult> {
  const fx = await FxRate.find().sort({ month: -1 }).select("month inrPerUsd").lean<{ month: string; inrPerUsd: number }[]>();
  const rateFor = makeRateFor(fx, fx[0]?.inrPerUsd ?? 86);
  const { rows, skipped } = usdRows(accounts, rateFor);
  for (const s of skipped) problems.push(`${s.account} is billed in ${s.currency}: only USD and INR accounts are converted, so its spend is left out.`);

  const themes = (await Theme.find().select("name").lean<{ _id: unknown; name: string }[]>()).map((t) => ({ id: String(t._id), name: t.name }));
  const nameById = new Map(themes.map((t) => [t.id, t.name]));
  const maps = await AdsCampaignMap.find().lean<{ text: string; themeId: unknown }[]>();
  const explicit = maps.map((m) => [m.text, nameById.get(String(m.themeId)) ?? ""] as [string, string]).filter(([, n]) => n);
  const mapped = mapAdsToThemes(rows, themes, explicit);

  // Replace what an earlier sync stored for these months (a theme whose campaigns stopped spending must not keep an old figure).
  await AdSpend.deleteMany({ source: "google_ads", month: { $gte: sinceMonth } });
  let rowsWritten = 0;
  let totalUsd = 0;
  for (const [themeId, months] of mapped.byTheme) {
    for (const [month, usd] of months) {
      const amountUsd = round2(usd);
      if (amountUsd <= 0) continue;
      await AdSpend.updateOne({ themeId, month, source: "google_ads" }, { $set: { amountUsd } }, { upsert: true });
      rowsWritten++;
      totalUsd += amountUsd;
    }
  }

  const result: AdsSyncResult = {
    at: new Date().toISOString(),
    sinceMonth,
    accounts: accounts.length,
    rowsWritten,
    totalUsd: round2(totalUsd),
    unmapped: mapped.unmapped.map((u) => ({ campaign: u.campaign, usd: round2(u.cost), reason: u.reason })),
    problems,
  };
  await CostSettings.updateOne({ key: "main" }, { $set: { adsLastSyncAt: new Date(), adsLastSource: source, adsLastResult: result } }, { upsert: true });
  if (source === "api") await AdsConnection.updateOne({ key: "ads" }, { $set: { lastError: problems.length ? problems[0] : null } });
  return result;
}

/** Reads the spend sheet a Google Ads script fills (Settings > Google Ads > "Spend sheet") and stores it like the API read. */
export async function syncAdsSpendFromSheet(): Promise<AdsSyncResult> {
  const settings = await CostSettings.findOne({ key: "main" }).select("adsSheetUrl").lean<{ adsSheetUrl?: string | null } | null>();
  const id = settings?.adsSheetUrl ? spreadsheetIdFromUrl(settings.adsSheetUrl) : null;
  if (!id) throw new Error("No spend sheet address is saved.");
  const token = await serviceChatToken(await serviceRefreshToken());
  const base = "https://sheets.googleapis.com/v4/spreadsheets";
  const meta = await serviceChatGet<{ sheets?: { properties?: { title?: string } }[] }>(token, `${base}/${id}?fields=sheets.properties.title`);
  const titles = (meta.sheets ?? []).map((s) => s.properties?.title).filter((t): t is string => !!t);
  const title = titles.includes("Spend") ? "Spend" : titles[0];
  if (!title) throw new Error("The sheet has no tab.");
  const values = await serviceChatGet<{ values?: unknown[][] }>(token, `${base}/${id}/values/${encodeURIComponent(title)}?majorDimension=ROWS`);
  const { accounts, sinceMonth, skipped } = accountsFromSheetRows(values.values ?? []);
  if (!sinceMonth) throw new Error("The sheet has a header but no spend rows yet. Run the script in Google Ads first.");
  const problems = skipped > 0 ? [`${skipped} row(s) in the sheet could not be read and were skipped.`] : [];
  // The optional "Accounts" tab: lifetime spend and balance per account. A sheet from an older script has none; that is not a problem.
  if (titles.includes("Accounts")) {
    const info = await serviceChatGet<{ values?: unknown[][] }>(token, `${base}/${id}/values/Accounts?majorDimension=ROWS`);
    const list = accountInfoFromRows(info.values ?? []);
    await CostSettings.updateOne({ key: "main" }, { $set: { adsAccounts: list } }, { upsert: true });
  }
  return storeSpend(accounts, sinceMonth, problems, "sheet");
}
