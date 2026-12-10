import { connectToDatabase } from "@/lib/db/connect";
import { createRepeatingJob } from "@/lib/jobs/repeatingJob";
import { withLease } from "@/lib/jobs/lease";
import { AdsConnection } from "@/models/ads-connection";
import { hasDeveloperToken } from "./googleAds";
import { syncAdsSpend } from "./spend";

// Reads Google Ads spend once a day (owner 2026-12-10): the last 3 months, so a late adjustment to a recent month is picked up; older history is read
// once from Settings > Google Ads ("Read all history"). Skipped while Google Ads is not connected or has no developer token. Started from instrumentation.ts.
const DAY_MS = 24 * 60 * 60 * 1000;

export const startAdsScheduler = createRepeatingJob(
  "ads-sync",
  "ads-sync",
  DAY_MS,
  async () => {
    if (!hasDeveloperToken()) return;
    await connectToDatabase();
    const conn = await AdsConnection.findOne({ key: "ads" }).select("status").lean<{ status: string } | null>();
    if (conn?.status !== "active") return;
    const d = new Date(Date.now() + 5.5 * 3_600_000);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - 3);
    await withLease("ads-sync", 15 * 60_000, () => syncAdsSpend(d.toISOString().slice(0, 7)));
  },
  10 * 60_000
);
