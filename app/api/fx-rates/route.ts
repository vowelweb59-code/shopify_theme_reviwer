import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { FxRate } from "@/models/fx-rate";

// The stored USD to INR rate per month (the rate on the 7th, see lib/themes/fxRates.ts), for Cost vs Earning.
export async function GET() {
  await connectToDatabase();
  const rates = await FxRate.find()
    .sort({ month: 1 })
    .select("month inrPerUsd rateDate source")
    .lean<{ month: string; inrPerUsd: number; rateDate: string | null; source: string }[]>();
  return NextResponse.json({ rates: rates.map((r) => ({ month: r.month, inrPerUsd: r.inrPerUsd, rateDate: r.rateDate, source: r.source })) });
}
