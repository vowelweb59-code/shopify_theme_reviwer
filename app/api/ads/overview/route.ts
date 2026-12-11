import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { AdSpend, CostSettings } from "@/models/cost-settings";
import { Theme } from "@/models/theme";
import type { AccountInfo } from "@/lib/ads/sheetSpend";

// The Google Ads tab: each account's balance, this month's spend and budget (from the spend sheet's "Accounts" tab), and this month's spend by theme.
export async function GET() {
  await connectToDatabase();
  const month = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 7);
  const [settings, themeSpend, themes] = await Promise.all([
    CostSettings.findOne({ key: "main" }).select("adsAccounts adsLastSyncAt adsLastSource adsSheetUrl").lean<{
      adsAccounts?: AccountInfo[] | null;
      adsLastSyncAt?: Date | null;
      adsLastSource?: string | null;
      adsSheetUrl?: string | null;
    } | null>(),
    AdSpend.find({ source: "google_ads", month }).select("themeId amountUsd").lean<{ themeId: unknown; amountUsd: number }[]>(),
    Theme.find().select("name").lean<{ _id: unknown; name: string }[]>(),
  ]);
  const names = new Map(themes.map((t) => [String(t._id), t.name]));
  return NextResponse.json({
    month,
    sheetSaved: Boolean(settings?.adsSheetUrl),
    lastSyncAt: settings?.adsLastSyncAt ?? null,
    accounts: settings?.adsAccounts ?? [],
    themes: themeSpend
      .map((s) => ({ name: names.get(String(s.themeId)) ?? "Theme", usd: Math.round(s.amountUsd * 100) / 100 }))
      .sort((a, b) => b.usd - a.usd || a.name.localeCompare(b.name)),
  });
}
