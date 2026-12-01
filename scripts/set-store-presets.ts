/**
 * Sets the preset of stores BY HAND (the same field as Sales > Stores > preset), several at once, for one theme. A store is found by its
 * live domain (e.g. unionstarluxe.com) or its myshopify domain; each must match exactly one store of that theme. A manual preset wins over
 * detection, so the sales count under it from then on. Special values: the theme's own name = its main preset, "Password protected",
 * "Store closed", "Dropped" (the classification rows of Sales > Presets).
 *
 *   npx tsx --env-file=.env.production.local scripts/set-store-presets.ts --theme Dynamic \
 *     --preset Dynamic unionstarluxe.com altafasil.com --preset "Password protected" selvy.com.au            # dry run
 *   ... add --apply to write. To undo one store: Sales > Stores, set its preset back to "auto".
 */
import { connectToDatabase } from "../lib/db/connect";
import { SalesStore } from "../models/sales-store";
import { Theme } from "../models/theme";

const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const themeName = argv[argv.indexOf("--theme") + 1];

const host = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#].*$/, "");

/** Groups the arguments after each `--preset <name>` into [preset, domains[]]. */
function groups(): Array<[string, string[]]> {
  const out: Array<[string, string[]]> = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--preset") out.push([argv[++i], []]);
    else if (argv[i] === "--theme") i++;
    else if (!argv[i].startsWith("--") && out.length) out[out.length - 1][1].push(argv[i]);
  }
  return out;
}

async function main() {
  const work = groups();
  if (!themeName || !work.length)
    throw new Error("Usage: set-store-presets.ts --theme <Theme> --preset <Preset> <domain> ... [--preset <Preset> <domain> ...] [--apply]");
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  const theme = await Theme.findOne({ name: new RegExp(`^${themeName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") })
    .select("name")
    .lean<{ _id: unknown; name: string }>();
  if (!theme) throw new Error(`No theme named "${themeName}".`);
  const stores = await SalesStore.find({ themeId: theme._id })
    .select("shopDomain liveUrl status manualPreset detectedPreset")
    .lean<{ _id: unknown; shopDomain: string; liveUrl: string | null; status: string; manualPreset: string | null; detectedPreset: string | null }[]>();
  const updates: Array<{ id: unknown; preset: string }> = [];
  for (const [preset, domains] of work) {
    for (const d of domains) {
      const h = host(d);
      const hits = stores.filter((s) => host(s.shopDomain) === h || host(s.liveUrl) === h);
      if (hits.length !== 1) throw new Error(`${hits.length} ${theme.name} stores match "${d}"; need exactly one.`);
      const s = hits[0];
      console.log(`${h.padEnd(34)} ${s.status.padEnd(8)} manual ${s.manualPreset ?? "none"} -> ${preset}`);
      updates.push({ id: s._id, preset });
    }
  }
  if (!apply) return console.log(`\nDry run: ${updates.length} store(s), nothing written. Add --apply.`);
  for (const u of updates) await SalesStore.updateOne({ _id: u.id }, { $set: { manualPreset: u.preset } });
  console.log(`\nDone: ${updates.length} store(s) set.`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
);
