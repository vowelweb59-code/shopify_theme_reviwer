import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { withLease } from "@/lib/jobs/lease";
import { syncAllSalesSheets, syncThemeSalesSheet } from "@/lib/sales/googleSheet";
import { spreadsheetIdFromUrl } from "@/lib/sales/sheetUrl";
import { Theme } from "@/models/theme";

type Row = {
  _id: unknown;
  name: string;
  salesSheetUrl?: string | null;
  salesSheetSyncAt?: Date | null;
  salesSheetResult?: string | null;
  salesSheetOk?: boolean | null;
};

// GET /api/sales/google-sheets — every theme with the address of its sales Google Sheet and how the last read went.
export async function GET() {
  await connectToDatabase();
  // Only themes on the Theme Store (the Themes page's list): rejected and under-development themes have no sales to read. A theme that
  // already has a sheet saved stays listed, so nothing set up is hidden.
  const themes = await Theme.find({ $or: [{ themeStoreLive: { $ne: false } }, { salesSheetUrl: { $nin: [null, ""] } }] })
    .select("name salesSheetUrl salesSheetSyncAt salesSheetResult salesSheetOk")
    .sort({ name: 1 })
    .lean<Row[]>();
  return NextResponse.json({
    themes: themes.map((t) => ({
      id: String(t._id),
      name: t.name,
      url: t.salesSheetUrl ?? "",
      syncedAt: t.salesSheetSyncAt ? t.salesSheetSyncAt.toISOString() : null,
      result: t.salesSheetResult ?? null,
      ok: t.salesSheetOk ?? null,
    })),
  });
}

// PUT { themeId, url } — saves (or, with an empty url, removes) a theme's sheet address.
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string; url?: string } | null;
  const themeId = body?.themeId ?? "";
  if (!isValidObjectId(themeId)) return invalidIdResponse("themeId");
  const url = (body?.url ?? "").trim();
  if (url && !spreadsheetIdFromUrl(url)) {
    return NextResponse.json({ error: "That is not a Google Sheets address (https://docs.google.com/spreadsheets/d/...)." }, { status: 400 });
  }
  await connectToDatabase();
  const res = await Theme.updateOne(
    { _id: themeId },
    { $set: { salesSheetUrl: url || null, salesSheetSyncAt: null, salesSheetResult: null, salesSheetOk: null } }
  );
  if (!res.matchedCount) return NextResponse.json({ error: "Theme not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// POST { themeId? } — reads one theme's sheet now, or every theme's when no themeId is given.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string } | null;
  const themeId = body?.themeId ?? "";
  if (themeId && !isValidObjectId(themeId)) return invalidIdResponse("themeId");
  const leased = await withLease("sales-sheets", 15 * 60_000, () => (themeId ? syncThemeSalesSheet(themeId).then((r) => [r]) : syncAllSalesSheets()));
  if (!leased.ran) return NextResponse.json({ error: "A sheet read is already running. Try again in a minute." }, { status: 409 });
  return NextResponse.json({ results: leased.value });
}
