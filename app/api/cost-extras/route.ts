import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { AdSpend, CostSettings } from "@/models/cost-settings";
import { Project } from "@/models/project";
import { SaleRecord } from "@/models/sale-record";
import { Theme } from "@/models/theme";

const MONTH_RE = /^\d{4}-\d{2}$/;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The inputs of Cost vs Earning that are not hours: the pay settings, the Google Ads spend rows, and the default list of themes the ads
 * manager works on (Vowel Web themes whose first sale was before Voltix's, owner 2026-12-07). Pay amounts live in the database only.
 */
export async function GET() {
  await connectToDatabase();
  const [settings, adSpend, themes, vowelWeb, firstSales] = await Promise.all([
    CostSettings.findOne({ key: "main" }).lean<{
      adsManagerMonthlyInr?: number | null;
      commissionPerSaleInr?: number | null;
      adsManagerThemeIds?: unknown[] | null;
    }>(),
    AdSpend.find().sort({ month: -1 }).lean<{ _id: unknown; themeId: unknown; month: string; amountUsd: number; source: string; note?: string }[]>(),
    Theme.find().select("name themeStoreLive").lean<{ _id: unknown; name: string; themeStoreLive?: boolean | null }[]>(),
    Project.find({ type: "theme_development", portal: "Vowel Web" }).distinct("themeId"),
    SaleRecord.aggregate<{ _id: unknown; first: string }>([{ $group: { _id: "$themeId", first: { $min: "$month" } } }]),
  ]);
  const firstById = new Map(firstSales.map((f) => [String(f._id), f.first]));
  const voltix = themes.find((t) => t.name.trim().toLowerCase() === "voltix");
  const voltixFirst = voltix ? firstById.get(String(voltix._id)) : undefined;
  const defaults = vowelWeb.map(String).filter((id) => {
    const f = firstById.get(id);
    return !voltixFirst || (f !== undefined && f < voltixFirst);
  });
  return NextResponse.json({
    settings: {
      adsManagerMonthlyInr: settings?.adsManagerMonthlyInr ?? null,
      commissionPerSaleInr: settings?.commissionPerSaleInr ?? null,
      adsManagerThemeIds: settings?.adsManagerThemeIds ? settings.adsManagerThemeIds.map(String) : null,
    },
    defaultAdsManagerThemeIds: defaults,
    themes: themes.map((t) => ({ themeId: String(t._id), name: t.name, live: t.themeStoreLive !== false })).sort((a, b) => a.name.localeCompare(b.name)),
    adSpend: adSpend.map((a) => ({
      id: String(a._id),
      themeId: String(a.themeId),
      month: a.month,
      amountUsd: a.amountUsd,
      source: a.source,
      note: a.note ?? "",
    })),
  });
}

// PUT { adsManagerMonthlyInr, commissionPerSaleInr, adsManagerThemeIds | null } — saves the settings (any field left out is unchanged).
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  const set: Record<string, unknown> = {};
  for (const key of ["adsManagerMonthlyInr", "commissionPerSaleInr"] as const) {
    if (key in body) {
      if (body[key] !== null && num(body[key]) === null) return NextResponse.json({ error: `${key} must be a number of 0 or more.` }, { status: 400 });
      set[key] = body[key];
    }
  }
  if ("adsManagerThemeIds" in body) {
    const ids = body.adsManagerThemeIds;
    if (ids !== null && (!Array.isArray(ids) || !ids.every((i) => typeof i === "string" && isValidObjectId(i)))) return invalidIdResponse("adsManagerThemeIds");
    set.adsManagerThemeIds = ids;
  }
  await connectToDatabase();
  await CostSettings.updateOne({ key: "main" }, { $set: set, $setOnInsert: { key: "main" } }, { upsert: true });
  return NextResponse.json({ ok: true });
}

// POST { themeId, month: "YYYY-MM", amountUsd, note? } — saves one month's Google Ads spend for a theme (replaces a typed value for that month).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string; month?: string; amountUsd?: number; note?: string } | null;
  if (!body || !isValidObjectId(body.themeId)) return invalidIdResponse("themeId");
  if (!body.month || !MONTH_RE.test(body.month)) return NextResponse.json({ error: "month must be YYYY-MM." }, { status: 400 });
  if (num(body.amountUsd) === null) return NextResponse.json({ error: "amountUsd must be a number of 0 or more." }, { status: 400 });
  await connectToDatabase();
  await AdSpend.updateOne(
    { themeId: body.themeId, month: body.month, source: "manual" },
    { $set: { amountUsd: body.amountUsd, note: (body.note ?? "").slice(0, 200) } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true });
}

// DELETE ?id= — removes one ad spend row.
export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!isValidObjectId(id)) return invalidIdResponse("id");
  await connectToDatabase();
  await AdSpend.deleteOne({ _id: id });
  return NextResponse.json({ ok: true });
}
