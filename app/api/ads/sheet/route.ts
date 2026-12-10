import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { withLease } from "@/lib/jobs/lease";
import { ADS_SPEND_SCRIPT } from "@/lib/ads/adsScript";
import { syncAdsSpendFromSheet } from "@/lib/ads/spend";
import { spreadsheetIdFromUrl } from "@/lib/sales/sheetUrl";
import { CostSettings } from "@/models/cost-settings";

// The Google Sheet a Google Ads script writes spend into (no developer token needed). GET: the saved address and the script to paste into Google Ads.
export async function GET() {
  await connectToDatabase();
  const s = await CostSettings.findOne({ key: "main" }).select("adsSheetUrl").lean<{ adsSheetUrl?: string | null } | null>();
  return NextResponse.json({ sheetUrl: s?.adsSheetUrl ?? null, script: ADS_SPEND_SCRIPT });
}

// PUT { url } — saves the sheet address (empty clears it).
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { url?: string } | null;
  const url = (body?.url ?? "").trim();
  if (url && !spreadsheetIdFromUrl(url)) return NextResponse.json({ error: "That is not a Google Sheets address." }, { status: 400 });
  await connectToDatabase();
  await CostSettings.updateOne({ key: "main" }, { $set: { adsSheetUrl: url || null } }, { upsert: true });
  return NextResponse.json({ ok: true });
}

// POST — reads the sheet now and stores the spend.
export async function POST() {
  await connectToDatabase();
  try {
    const run = await withLease("ads-sync", 15 * 60_000, () => syncAdsSpendFromSheet());
    if (!run.ran) return NextResponse.json({ error: "A Google Ads read is already running." }, { status: 409 });
    return NextResponse.json({ result: run.value });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't read the sheet." }, { status: 502 });
  }
}
