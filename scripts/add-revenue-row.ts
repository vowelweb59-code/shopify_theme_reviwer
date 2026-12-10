import { connectToDatabase } from "@/lib/db/connect";
import { recordServiceAudit } from "@/lib/service/audit/record";
import { ServiceRevenueTaken } from "@/models/service-revenue";

// Adds ONE sales-sheet row by hand for money the sheet does not carry (owner, 2026-12-10: a payment received for a project moved to Not started).
// Dry run unless --apply; refuses when a row for that month, client and profile already exists (use set-revenue-row.ts to change it).
// The amount is an argument, never written into the code or the repository:
//
//   npx tsx --env-file=.env.production.local scripts/add-revenue-row.ts --month=2026-12 --client="Name" --profile="Fivestar" --total=<dollars> [--apply]
//
// --total is in dollars. A later `import-revenue-sheet.ts --months=<month> --apply` replaces that month's rows, so re-add this one if the
// sheet still lacks it. Audit action: revenue.add_row.
const apply = process.argv.includes("--apply");
const arg = (name: string) =>
  process.argv
    .find((a) => a.startsWith(`--${name}=`))
    ?.slice(name.length + 3)
    .trim();

async function main() {
  const month = arg("month");
  const client = arg("client");
  const profile = arg("profile") || null;
  const totalText = arg("total");
  const total = totalText === undefined || totalText === "" ? NaN : Number(totalText);
  if (!month || !/^\d{4}-\d{2}$/.test(month) || !client || !Number.isFinite(total)) {
    throw new Error('Usage: add-revenue-row.ts --month=YYYY-MM --client="Name" [--profile=Name] --total=<dollars> [--apply]');
  }
  await connectToDatabase();
  const existing = await ServiceRevenueTaken.find({ month, clientName: client, ...(profile ? { profile } : {}) }).lean();
  if (existing.length > 0)
    throw new Error(`${existing.length} row(s) already exist for ${month} / ${client}${profile ? ` / ${profile}` : ""}. Nothing changed.`);
  const amountCents = Math.round(total * 100);
  console.log(`${apply ? "APPLYING" : "Dry run"}: add ${month} ${client} (${profile ?? "no profile"}): ${(amountCents / 100).toFixed(2)}`);
  if (!apply) return console.log("Nothing written. Add --apply to save.");
  await ServiceRevenueTaken.create({ month, clientName: client, profile, section: null, bde: null, amountCents });
  await recordServiceAudit("revenue.add_row", { month, client, profile, amountCents });
  console.log("Done.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
