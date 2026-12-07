/**
 * Sets the pay inputs of Cost vs Earning (they are never typed on a page or written in the code): the ads manager's monthly pay and the owner's
 * commission per net sale, both in INR, and optionally the list of themes the ads manager works on. Dry run unless --apply.
 *
 *   npx tsx --env-file=.env.production.local scripts/set-cost-pay.ts --ads-manager-inr <n> --commission-inr <n> [--ads-themes "Adorn,Dynamic"] [--apply]
 *
 * Without --ads-themes the default stays: Vowel Web themes whose first sale was before Voltix's. `--ads-themes default` goes back to it.
 */
import { connectToDatabase } from "../lib/db/connect";
import { CostSettings } from "../models/cost-settings";
import { Theme } from "../models/theme";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const set: Record<string, unknown> = {};
  for (const [flag, key] of [
    ["ads-manager-inr", "adsManagerMonthlyInr"],
    ["commission-inr", "commissionPerSaleInr"],
  ] as const) {
    const v = arg(flag);
    if (v === undefined) continue;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`--${flag} must be a number of 0 or more.`);
    set[key] = n;
  }
  const mongoose = await connectToDatabase();
  console.log(`${process.argv.includes("--apply") ? "APPLY" : "Dry run"} against ${mongoose.connection.host} / ${mongoose.connection.name}`);
  const themesArg = arg("ads-themes");
  if (themesArg !== undefined) {
    if (themesArg === "default") set.adsManagerThemeIds = null;
    else {
      const names = themesArg.split(",").map((n) => n.trim().toLowerCase());
      const themes = await Theme.find().select("name").lean<{ _id: unknown; name: string }[]>();
      const found = names.map((n) => themes.find((t) => t.name.toLowerCase() === n));
      const missing = names.filter((_, i) => !found[i]);
      if (missing.length) throw new Error(`No theme named: ${missing.join(", ")}`);
      set.adsManagerThemeIds = found.map((t) => t!._id);
    }
  }
  if (!Object.keys(set).length) throw new Error("Nothing to set.");
  console.log("Would set:", Object.keys(set).join(", "), "(amounts are not printed)");
  if (!process.argv.includes("--apply")) return await mongoose.disconnect();
  await CostSettings.updateOne({ key: "main" }, { $set: set, $setOnInsert: { key: "main" } }, { upsert: true });
  console.log("Saved.");
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
