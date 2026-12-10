import { connectToDatabase } from "../lib/db/connect";
import { monthlyRates, PAY_DAY } from "../lib/themes/fxRates";
import { FxRate } from "../models/fx-rate";

// Stores the USD to INR rate for each month for Cost vs Earning (owner, 2026-12-10: salaries are paid on the 7th, so a month is converted at the
// rate on the 7th). Rates come from the European Central Bank's daily reference rates through api.frankfurter.dev (free, no key, only dates are
// sent). A 7th on a weekend or holiday uses the last business day before it. Dry run unless --apply:
//
//   npx tsx --env-file=.env.production.local scripts/fetch-fx-rates.ts [--from=2023-01] [--apply]
//   npx tsx --env-file=.env.production.local scripts/fetch-fx-rates.ts --set 2026-11=94.1 [--apply]     (a rate by hand, e.g. your bank's)
//
// Months whose 7th has not come yet are skipped. Rows set by hand (source "manual") are never overwritten by a fetch. Audit: none (a lookup table).
const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const arg = (n: string) => argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/;

const istToday = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

function monthsBetween(from: string, last: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  while (`${y}-${String(m).padStart(2, "0")}` <= last) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

async function main() {
  await connectToDatabase();
  const setIdx = argv.indexOf("--set");
  if (setIdx >= 0) {
    const [month, rateText] = (argv[setIdx + 1] ?? "").split("=");
    const rate = Number(rateText);
    if (!monthRe.test(month ?? "") || !Number.isFinite(rate) || rate <= 0) throw new Error("--set needs YYYY-MM=<INR per USD>, e.g. --set 2026-11=94.1");
    console.log(`${apply ? "APPLYING" : "Dry run"}: ${month} = ${rate} INR per USD (manual)`);
    if (!apply) return console.log("Nothing written. Add --apply to save.");
    await FxRate.updateOne({ month }, { $set: { inrPerUsd: rate, rateDate: null, source: "manual" } }, { upsert: true });
    return console.log("Done.");
  }

  const from = arg("from") ?? "2023-01";
  if (!monthRe.test(from)) throw new Error("--from must be YYYY-MM.");
  const today = istToday();
  const lastMonth = today.slice(8, 10) >= String(PAY_DAY).padStart(2, "0") ? today.slice(0, 7) : prevMonth(today.slice(0, 7));
  const months = monthsBetween(from, lastMonth);
  const start = `${prevMonth(from)}-01`;
  const res = await fetch(`https://api.frankfurter.dev/v1/${start}..${today}?base=USD&symbols=INR`);
  if (!res.ok) throw new Error(`Rate service answered ${res.status}.`);
  const body = (await res.json()) as { rates: Record<string, { INR: number }> };
  const series = Object.fromEntries(Object.entries(body.rates).map(([d, v]) => [d, v.INR]));
  const found = monthlyRates(series, months);

  const manual = new Set((await FxRate.find({ source: "manual" }).select("month").lean<{ month: string }[]>()).map((r) => r.month));
  console.log(`${apply ? "APPLYING" : "Dry run"}: ${found.size} of ${months.length} months have a rate (manual rows kept: ${manual.size}).`);
  for (const [month, r] of [...found].sort(([a], [b]) => a.localeCompare(b)))
    console.log(`  ${month}  ${r.inrPerUsd}  (${r.date})${manual.has(month) ? "  kept manual" : ""}`);
  const missing = months.filter((m) => !found.has(m));
  if (missing.length) console.log(`No rate for: ${missing.join(", ")}`);
  if (!apply) return console.log("Nothing written. Add --apply to save.");
  for (const [month, r] of found) {
    if (manual.has(month)) continue;
    await FxRate.updateOne({ month }, { $set: { inrPerUsd: r.inrPerUsd, rateDate: r.date, source: "ecb" } }, { upsert: true });
  }
  console.log("Done. Cost vs Earning uses them on the next load.");
}

function prevMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
