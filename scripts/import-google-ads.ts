import path from "node:path";
import ExcelJS from "exceljs";
import { connectToDatabase } from "../lib/db/connect";
import { mapAdsToThemes, parseAdsReport } from "../lib/themes/googleAdsReport";
import { AdSpend } from "../models/cost-settings";
import { Theme } from "../models/theme";

// Imports Google Ads spend into the Google Ads column of Cost vs Earning (owner, 2026-12-10). In Google Ads: Reports > Campaign report, columns
// Month (or Day), Campaign, Cost; download as CSV or Excel. Export each account and run this once per file. Dry run unless --apply:
//
//   npx tsx --env-file=.env.production.local scripts/import-google-ads.ts "<report.csv|xlsx>" [--inr-per-usd=86] [--map "text=Theme" ...] [--apply]
//
// - A campaign goes to the one theme whose name is a whole word in the campaign name; --map "brand search=Zeal" (repeatable) overrides that.
//   Campaigns that match no theme, or several, are listed with their cost and are NOT imported (nothing is guessed).
// - Cost is in the account's currency: a "Cost (USD)" header is read as dollars; for any other currency pass --inr-per-usd (INR accounts).
// - Re-running replaces the rows this script wrote (source "google_ads") for the months and themes in the file, so a corrected export can be
//   imported again. Rows typed by hand (source "manual") are never touched: if one exists for the same theme and month the spend would count
//   twice, so those are listed and you remove the typed one on Cost vs Earning (Google Ads spend card).
const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const file = argv.find((a, i) => !a.startsWith("--") && (i === 0 || !["--map"].includes(argv[i - 1])));
const rateText = argv.find((a) => a.startsWith("--inr-per-usd="))?.split("=")[1];
const explicit = argv
  .map((a, i) => (argv[i - 1] === "--map" ? a : null))
  .filter((a): a is string => !!a)
  .map((a) => {
    const i = a.lastIndexOf("=");
    if (i <= 0) throw new Error(`--map needs "campaign text=Theme", got "${a}".`);
    return [a.slice(0, i), a.slice(i + 1)] as [string, string];
  });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

async function readGrid(f: string): Promise<unknown[][]> {
  const wb = new ExcelJS.Workbook();
  const ext = path.extname(f).toLowerCase();
  const sheet = ext === ".csv" ? await wb.csv.readFile(f) : (await wb.xlsx.readFile(f)).worksheets[0];
  const grid: unknown[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row) =>
    grid.push((row.values as unknown[]).slice(1).map((v) => (v && typeof v === "object" && "result" in v ? (v as { result: unknown }).result : v)))
  );
  return grid;
}

async function main() {
  if (!file) throw new Error('Usage: import-google-ads.ts "<report.csv|xlsx>" [--inr-per-usd=86] [--map "text=Theme"] [--apply]');
  const report = parseAdsReport(await readGrid(file));
  const currency = report.currency ?? "USD";
  let divisor = 1;
  if (currency !== "USD") {
    const rate = Number(rateText);
    if (currency !== "INR" || !Number.isFinite(rate) || rate <= 0) {
      throw new Error(`The cost column is in ${currency}. Only INR can be converted: pass --inr-per-usd=<rate>.`);
    }
    divisor = rate;
  }
  console.log(
    `${report.rows.length} rows read (${report.skipped} skipped: totals and blank lines), cost in ${currency}${divisor !== 1 ? ` at ${divisor} per USD` : ""}.`
  );

  await connectToDatabase();
  const themes = (await Theme.find().select("name").lean<{ _id: unknown; name: string }[]>()).map((t) => ({ id: String(t._id), name: t.name }));
  const mapping = mapAdsToThemes(report.rows, themes, explicit);
  const nameOf = new Map(themes.map((t) => [t.id, t.name]));

  const writes: { themeId: string; month: string; usd: number }[] = [];
  for (const [themeId, months] of mapping.byTheme)
    for (const [month, cost] of months) writes.push({ themeId, month, usd: Math.round((cost / divisor) * 100) / 100 });
  writes.sort((a, b) => (nameOf.get(a.themeId) ?? "").localeCompare(nameOf.get(b.themeId) ?? "") || a.month.localeCompare(b.month));

  console.log("\nTheme / month / spend:");
  for (const w of writes) console.log(`  ${(nameOf.get(w.themeId) ?? w.themeId).padEnd(14)} ${w.month}  ${usd.format(w.usd)}`);
  console.log(`  Total mapped: ${usd.format(writes.reduce((n, w) => n + w.usd, 0))}`);

  if (mapping.unmapped.length > 0) {
    console.log('\nNOT imported (no single theme found; add --map "text=Theme" to place one):');
    for (const u of mapping.unmapped) console.log(`  ${usd.format(u.cost / divisor)}  ${u.campaign}  (${u.reason})`);
  }

  const typed = await AdSpend.find({ source: "manual", $or: writes.map((w) => ({ themeId: w.themeId, month: w.month })) })
    .select("themeId month amountUsd")
    .lean<{ themeId: unknown; month: string; amountUsd: number }[]>();
  if (typed.length > 0) {
    console.log("\nWARNING: spend typed by hand already exists for these, so it would count twice. Remove the typed row on Cost vs Earning:");
    for (const t of typed) console.log(`  ${nameOf.get(String(t.themeId)) ?? t.themeId} ${t.month}  typed ${usd.format(t.amountUsd)}`);
  }

  if (!apply) return console.log("\nDry run. Nothing written. Add --apply to save.");
  for (const w of writes) {
    await AdSpend.updateOne({ themeId: w.themeId, month: w.month, source: "google_ads" }, { $set: { amountUsd: w.usd } }, { upsert: true });
  }
  console.log(`\nSaved ${writes.length} theme-month rows. Cost vs Earning shows them on the next load.`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
