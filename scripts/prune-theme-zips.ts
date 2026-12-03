/**
 * Frees the space taken by old theme ZIPs (owner 2026-12-01: the code now comes from Git, so old uploads are not needed). For every theme
 * it keeps ONLY the newest stored ZIP of the theme's latest version (what the next audit reads) and deletes every other ZIP: its bytes
 * in GridFS and its ThemeZip record. Version records and audit results stay; only "re-run an audit of an old version" stops working.
 * The automatic Git audit does the same after each new commit (lib/themes/pruneZips.ts), so this is a one-time clean-up.
 *
 *   npx tsx --env-file=.env.production.local scripts/prune-theme-zips.ts            # dry run, prints what would go
 *   npx tsx --env-file=.env.production.local scripts/prune-theme-zips.ts --apply    # deletes
 */
import { connectToDatabase } from "../lib/db/connect";
import { planZipPrune, pruneThemeZips } from "../lib/themes/pruneZips";
import { Theme } from "../models/theme";

const apply = process.argv.includes("--apply");
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

async function main() {
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  const themes = await Theme.find({}).select("name").sort({ name: 1 }).lean<{ _id: unknown; name: string }[]>();
  let freed = 0;
  let removed = 0;
  for (const theme of themes) {
    const { latestVersion, keep, drop } = await planZipPrune(theme._id);
    if (drop.length === 0) continue;
    const size = drop.reduce((n, z) => n + z.sizeBytes, 0);
    console.log(
      `${theme.name}: keep ${latestVersion} (${keep ? mb(keep.sizeBytes) : "none"}), ${apply ? "deleting" : "would delete"} ${drop.length} ZIP(s), ${mb(size)}`
    );
    freed += size;
    removed += drop.length;
    if (apply) await pruneThemeZips(theme._id);
  }
  console.log(`\n${apply ? "Deleted" : "Would delete"} ${removed} ZIP(s), ${mb(freed)}.${apply ? "" : " Dry run: nothing written. Add --apply."}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
);
