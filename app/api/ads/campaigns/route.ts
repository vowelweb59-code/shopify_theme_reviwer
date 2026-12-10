import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { AdsCampaignMap } from "@/models/ads-campaign-map";
import { CostSettings } from "@/models/cost-settings";
import { Theme } from "@/models/theme";

// GET: the campaigns the last sync could not place on a theme, the hand mappings, and the themes to pick from.
export async function GET() {
  await connectToDatabase();
  const [settings, maps, themes] = await Promise.all([
    CostSettings.findOne({ key: "main" }).select("adsLastResult adsLastSyncAt adsLastSource adsSheetUrl adsAccounts").lean<{
      adsLastResult?: { unmapped?: unknown[] } | null;
      adsLastSyncAt?: Date | null;
      adsLastSource?: string | null;
      adsSheetUrl?: string | null;
      adsAccounts?: unknown[] | null;
    } | null>(),
    AdsCampaignMap.find().sort({ text: 1 }).lean<{ _id: unknown; text: string; themeId: unknown }[]>(),
    Theme.find().select("name").sort({ name: 1 }).lean<{ _id: unknown; name: string }[]>(),
  ]);
  return NextResponse.json({
    unmapped: settings?.adsLastResult?.unmapped ?? [],
    lastResult: settings?.adsLastResult ?? null,
    lastSyncAt: settings?.adsLastSyncAt ?? null,
    lastSource: settings?.adsLastSource ?? null,
    sheetUrl: settings?.adsSheetUrl ?? null,
    accountInfo: settings?.adsAccounts ?? [],
    maps: maps.map((m) => ({ id: String(m._id), text: m.text, themeId: String(m.themeId) })),
    themes: themes.map((t) => ({ themeId: String(t._id), name: t.name })),
  });
}

// POST { text, themeId } — places every campaign whose name contains `text` on that theme (read at the next sync).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { text?: string; themeId?: string } | null;
  const text = body?.text?.trim();
  if (!text) return NextResponse.json({ error: "text is required." }, { status: 400 });
  if (!isValidObjectId(body?.themeId)) return invalidIdResponse("themeId");
  await connectToDatabase();
  await AdsCampaignMap.updateOne({ text }, { $set: { themeId: body!.themeId } }, { upsert: true });
  return NextResponse.json({ ok: true });
}

// DELETE ?id= — removes one hand mapping.
export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!isValidObjectId(id)) return invalidIdResponse("id");
  await connectToDatabase();
  await AdsCampaignMap.deleteOne({ _id: id });
  return NextResponse.json({ ok: true });
}
