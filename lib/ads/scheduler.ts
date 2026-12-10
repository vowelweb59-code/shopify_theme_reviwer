import { connectToDatabase } from "@/lib/db/connect";
import { createRepeatingJob } from "@/lib/jobs/repeatingJob";
import { withLease } from "@/lib/jobs/lease";
import { AdsConnection } from "@/models/ads-connection";
import { hasDeveloperToken } from "./googleAds";
import { syncAdsSpend, syncAdsSpendFromSheet } from "./spend";
import { CostSettings } from "@/models/cost-settings";

// Reads Google Ads spend once a day (owner 2026-12-10). Through the API: the last 3 months (older history once from Settings > Google Ads, "Read all
// history"). Through the spend sheet a Google Ads script fills: whatever months the sheet holds. Skipped when neither is set up. Started from instrumentation.ts.
const DAY_MS = 24 * 60 * 60 * 1000;

export const startAdsScheduler = createRepeatingJob(
  "ads-sync",
  "ads-sync",
  DAY_MS,
  async () => {
    await connectToDatabase();
    // The live API when it is connected with a developer token; otherwise the sheet a Google Ads script fills (no token needed).
    const conn = hasDeveloperToken() ? await AdsConnection.findOne({ key: "ads" }).select("status").lean<{ status: string } | null>() : null;
    if (conn?.status === "active") {
      const d = new Date(Date.now() + 5.5 * 3_600_000);
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() - 3);
      await withLease("ads-sync", 15 * 60_000, () => syncAdsSpend(d.toISOString().slice(0, 7)));
      return;
    }
    const settings = await CostSettings.findOne({ key: "main" }).select("adsSheetUrl").lean<{ adsSheetUrl?: string | null } | null>();
    if (settings?.adsSheetUrl) await withLease("ads-sync", 15 * 60_000, () => syncAdsSpendFromSheet());
  },
  10 * 60_000
);
