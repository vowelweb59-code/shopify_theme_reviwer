import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { costExtras } from "@/lib/themes/costExtras";
import { AdSpend, CostSettings } from "@/models/cost-settings";
import { FxRate } from "@/models/fx-rate";
import { makeRateFor } from "@/lib/themes/fxRates";
import { Project } from "@/models/project";
import { SaleRecord } from "@/models/sale-record";
import { Theme } from "@/models/theme";

const MONTH_RE = /^\d{4}-\d{2}$/;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The non-hour costs of Cost vs Earning for a sales period: Google Ads spend and the service team's cost (the ads manager's pay split over
 * their themes, plus the owner's commission; owner 2026-12-07). The pay amounts live in the database, are set with scripts/set-cost-pay.ts and
 * are worked out here: the browser only gets each theme's total, never the amounts or the commission.
 * GET ?from=YYYY-MM&to=YYYY-MM&rate=<fallback INR per USD, for a month with no stored rate>
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const from = MONTH_RE.test(q.get("from") ?? "") ? q.get("from") : null;
  const to = MONTH_RE.test(q.get("to") ?? "") ? q.get("to") : null;
  const rate = Number(q.get("rate")) > 0 ? Number(q.get("rate")) : 86;
  await connectToDatabase();
  const [settings, adSpend, themes, vowelWeb, firstSales, saleCounts, fx] = await Promise.all([
    CostSettings.findOne({ key: "main" }).lean<{
      adsManagerMonthlyInr?: number | null;
      commissionPerSaleInr?: number | null;
      adsManagerThemeIds?: unknown[] | null;
    }>(),
    AdSpend.find().sort({ month: -1 }).lean<{ _id: unknown; themeId: unknown; month: string; amountUsd: number; source: string }[]>(),
    Theme.find().select("name themeStoreLive").lean<{ _id: unknown; name: string; themeStoreLive?: boolean | null }[]>(),
    Project.find({ type: "theme_development", portal: "Vowel Web" }).distinct("themeId"),
    SaleRecord.aggregate<{ _id: unknown; first: string }>([{ $group: { _id: "$themeId", first: { $min: "$month" } } }]),
    SaleRecord.aggregate<{ _id: { t: unknown; m: string; c: string }; n: number }>([
      { $match: { chargeType: { $in: ["sale", "refund"] } } },
      { $group: { _id: { t: "$themeId", m: "$month", c: "$chargeType" }, n: { $sum: 1 } } },
    ]),
    FxRate.find().select("month inrPerUsd").lean<{ month: string; inrPerUsd: number }[]>(),
  ]);
  // The INR pay settings are converted at each month's rate (the 7th, lib/themes/fxRates.ts); `rate` is the fallback for a month with none.
  const rateFor = makeRateFor(fx, rate);

  const firstById = new Map(firstSales.map((f) => [String(f._id), f.first]));
  const voltix = themes.find((t) => t.name.trim().toLowerCase() === "voltix");
  const voltixFirst = voltix ? firstById.get(String(voltix._id)) : undefined;
  const defaults = vowelWeb.map(String).filter((id) => !voltixFirst || (firstById.get(id) ?? "9999") < voltixFirst);
  const adsThemes = new Set((settings?.adsManagerThemeIds ?? defaults).map(String));

  const byKey = new Map<string, { themeId: string; month: string; netSales: number }>();
  for (const r of saleCounts) {
    const key = `${r._id.t}|${r._id.m}`;
    const cur = byKey.get(key) ?? { themeId: String(r._id.t), month: r._id.m, netSales: 0 };
    cur.netSales += r._id.c === "sale" ? r.n : -r.n;
    byKey.set(key, cur);
  }
  const result = costExtras({
    sales: [...byKey.values()],
    adSpend: adSpend.map((a) => ({ themeId: String(a.themeId), month: a.month, usd: a.amountUsd })),
    adsManagerThemeIds: adsThemes,
    adsManagerMonthlyUsd: (month) => (settings?.adsManagerMonthlyInr ?? 0) / rateFor(month),
    commissionPerSaleUsd: (month) => (settings?.commissionPerSaleInr ?? 0) / rateFor(month),
    from,
    to,
  });
  return NextResponse.json({
    themes: themes.map((t) => ({ themeId: String(t._id), name: t.name, live: t.themeStoreLive !== false })).sort((a, b) => a.name.localeCompare(b.name)),
    adSpend: adSpend.map((a) => ({ id: String(a._id), themeId: String(a.themeId), month: a.month, amountUsd: a.amountUsd, source: a.source })),
    extras: [...result].map(([themeId, e]) => ({
      themeId,
      adsUsd: e.adsUsd,
      serviceTeamUsd: Math.round((e.adsManagerUsd + e.commissionUsd) * 100) / 100,
    })),
  });
}

// POST { themeId, month: "YYYY-MM", amountUsd } — saves one month's Google Ads spend for a theme (replaces a typed value for that month).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string; month?: string; amountUsd?: number } | null;
  if (!body || !isValidObjectId(body.themeId)) return invalidIdResponse("themeId");
  if (!body.month || !MONTH_RE.test(body.month)) return NextResponse.json({ error: "month must be YYYY-MM." }, { status: 400 });
  if (num(body.amountUsd) === null) return NextResponse.json({ error: "amountUsd must be a number of 0 or more." }, { status: 400 });
  await connectToDatabase();
  await AdSpend.updateOne({ themeId: body.themeId, month: body.month, source: "manual" }, { $set: { amountUsd: body.amountUsd } }, { upsert: true });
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
