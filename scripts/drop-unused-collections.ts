/**
 * Drops the collections of features and logs removed on 2026-12-01 (owner): the Shopify App Store data (apps, categories, features), the
 * Google Ads connection (empty), and the two audit logs (the app no longer records them). Prints each collection's document count first;
 * only these names can be dropped.
 *
 *   npx tsx --env-file=.env.production.local scripts/drop-unused-collections.ts            # dry run
 *   npx tsx --env-file=.env.production.local scripts/drop-unused-collections.ts --apply    # drops them
 */
import { connectToDatabase } from "../lib/db/connect";

const apply = process.argv.includes("--apply");
const COLLECTIONS = [
  "shopifyapps",
  "shopifyappcategories",
  "shopifyappfeatures",
  "adsconnections",
  "service_audit_log",
  "admin_audit_log",
  // The Attendance feature removed on 2026-12-03 (owner): the stored leave announcements and the sync marks.
  "attendancemessages",
  "attendancesyncs",
];

async function main() {
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  const db = mongoose.connection.db!;
  const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
  for (const name of COLLECTIONS) {
    if (!existing.has(name)) {
      console.log(`${name}: not there`);
      continue;
    }
    const n = await db.collection(name).countDocuments();
    console.log(`${name}: ${n} document(s), ${apply ? "dropping" : "would drop"}`);
    if (apply) await db.collection(name).drop();
  }
  console.log(apply ? "\nDone." : "\nDry run: nothing written. Add --apply to drop them.");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
);
